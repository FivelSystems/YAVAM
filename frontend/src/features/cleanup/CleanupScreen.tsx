import { useState } from 'react';
import { AlertTriangle, FileCheck2, Loader2, Lock, RefreshCw, ScanSearch } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { CleanupKind } from '../../types';
import { formatBytes } from '../../utils/format';
import { countOf } from '../../utils/countOf';
import { useAuth } from '../auth/AuthContext';
import { describeBackendError } from '../../utils/passwordRules';
import { LibrarySwitcher } from '../layout/LibrarySwitcher';
import { RowPrivacy } from '../library/components/RelationRow';
import { usePocket } from '../pocket/PocketContext';
import { offerKey } from '../pocket/pocketContent';
import { ScreenNotice } from '../../components/common/ScreenNotice';
import { FindingList } from './components/FindingList';
import { FreeOnlineGate } from './components/FreeOnlineGate';
import { KeepRulePicker } from './components/KeepRulePicker';
import { KindPicker } from './components/KindPicker';
import { CLEANUP_KINDS } from './kinds';
import { useCleanupSelection } from './useCleanupSelection';

interface CleanupWorkspaceProps {
    libraryPath: string;
    privacy: RowPrivacy;
}

const ScanUnfinished = () => {
    const { scanPackages } = usePackageContext();
    return (
        <ScreenNotice Icon={ScanSearch} title="The last scan did not finish">
            <p>Every package has to be read before anything can be suggested.</p>
            <Button icon={<RefreshCw size={16} />} onClick={() => void scanPackages('requested')}>Scan again</Button>
        </ScreenNotice>
    );
};

const CleanupWorkspace = ({ libraryPath, privacy }: CleanupWorkspaceProps) => {
    const { libraryPackages: packages } = usePackageContext();
    const { actOn } = usePocket();
    const selection = useCleanupSelection(packages, libraryPath);
    const { findings, picked, isPicked, pick, ignoredCount, clearIgnored, online, replaceable } = selection;
    const [chosenKind, setChosenKind] = useState<CleanupKind | null>(null);
    const kind = chosenKind ?? CLEANUP_KINDS.find(({ id }) => findings.byKind[id].length > 0)?.id ?? 'duplicate';
    const shown = findings.byKind[kind];
    const pickedHere = shown.filter(isPicked).length;
    const pickedBytes = picked.reduce((sum, finding) => sum + finding.pkg.size, 0);
    const disabled = shown.filter(({ pkg }) => !pkg.isEnabled);
    const list = <FindingList key={kind} kind={kind} selection={selection} privacy={privacy} />;

    const review = () => actOn('delete', picked.map(({ pkg }) => pkg.filePath), { cleanup: Object.fromEntries(picked.map(finding => [finding.pkg.filePath, finding.kind])) });

    if (selection.error) {
        return <ScreenNotice Icon={AlertTriangle} title="This did not work"><p>{describeBackendError(selection.error)}</p><Button onClick={selection.retry}>Try again</Button></ScreenNotice>;
    }
    if (!selection.answer) return <div role="status" aria-label="Looking for things to clean up" className="h-full grid place-content-center"><Loader2 size={28} className="animate-spin text-accent-text" /></div>;
    if (!selection.answer.isScanned) return <ScanUnfinished />;

    return (
        <>
            <div className="flex-1 min-h-0 flex flex-col md:flex-row max-md:overflow-y-auto">
                <aside className="shrink-0 md:w-72 md:overflow-y-auto custom-scrollbar px-3 pb-3 md:pl-6 md:pr-3 md:pb-4 grid content-start gap-4">
                    <KindPicker selection={selection} active={kind} onPick={setChosenKind} />
                    {shown.length > 0 && (
                        <>
                            <p className="text-sm text-soft">{CLEANUP_KINDS.find(({ id }) => id === kind)!.help}</p>
                            {kind === 'duplicate' && <KeepRulePicker selection={selection} />}
                            <div className="flex items-center gap-2 text-sm text-soft">
                                <span className="flex-1 tabular-nums">{pickedHere.toLocaleString()} of {shown.length.toLocaleString()} to delete</span>
                                {/* Picking every duplicate at once would leave no copy of anything. */}
                                {kind === 'online' && disabled.length > 0 && <Button variant="ghost" size="sm" onClick={() => pick(disabled, true)}>Disabled</Button>}
                                {kind !== 'duplicate' && <Button variant="ghost" size="sm" disabled={pickedHere === shown.length} onClick={() => pick(shown, true)}>All</Button>}
                                <Button variant="ghost" size="sm" disabled={pickedHere === 0} onClick={() => pick(shown, false)}>{kind === 'duplicate' ? 'Keep all' : 'None'}</Button>
                            </div>
                        </>
                    )}
                    {kind === 'online' && online.result && online.result.neededCount > 0 && (
                        <p className="text-sm text-muted">{countOf(online.result.neededCount, 'more package')} {online.result.neededCount === 1 ? 'is' : 'are'} on the VaM Hub too, but others depend on {online.result.neededCount === 1 ? 'it' : 'them'}.</p>
                    )}
                    {kind === 'corrupt' && shown.length > 0 && online.isOnline && (online.result
                        ? replaceable.length > 0 && <Button variant="secondary" icon={<FileCheck2 size={16} />} onClick={() => actOn('install', replaceable.map(offerKey), { includesDependencies: false })}>Replace {replaceable.length.toLocaleString()} from the VaM Hub…</Button>
                        : <Button variant="secondary" disabled={online.isAsking} onClick={() => void online.ask()}>{online.isAsking ? 'Asking the VaM Hub…' : 'Look for replacements'}</Button>
                    )}
                    {ignoredCount > 0 && (
                        <button onClick={clearIgnored} className="text-left text-xs text-accent-text hover:underline">{countOf(ignoredCount, 'package')} never suggested. Suggest again</button>
                    )}
                </aside>
                <div className="md:flex-1 min-w-0 md:overflow-y-auto custom-scrollbar px-3 pb-6 md:px-4 md:pr-6 md:pb-10 md:[mask-image:linear-gradient(#000_calc(100%-28px),transparent)]">
                    {kind === 'online' ? <FreeOnlineGate search={online}>{list}</FreeOnlineGate> : list}
                </div>
            </div>
            <footer className="shrink-0 flex items-center gap-3 mx-3 md:mx-6 mb-1 md:mb-3.5 py-2 pl-5 pr-2 rounded-3xl bg-float shadow-floating">
                <p aria-live="polite" className="flex-1 min-w-0 text-sm text-soft">
                    {picked.length === 0 ? 'Nothing picked' : `${countOf(picked.length, 'file')} to delete, ${formatBytes(pickedBytes, 1)}`}
                </p>
                <Button disabled={picked.length === 0 || selection.isLoading} onClick={review}>Review…</Button>
            </footer>
        </>
    );
};

/** Suggests what could be removed from the open library. Deleting goes through the action window. */
export const CleanupScreen = ({ privacy }: { privacy: RowPrivacy }) => {
    const { activeLibraryPath, nameOf } = useLibraryContext();
    const { libraryPackages: packages, loadedLibraryPath, loading, scanStages, scanPackages } = usePackageContext();
    const { isGuest } = useAuth();
    const { canEdit } = useLibraryAccess();
    const isPhone = useIsPhone();

    // Missing entries would make packages look unused, so a partial scan is not enough.
    const isLibraryKnown = !loading && scanStages.analyzing.done && loadedLibraryPath === activeLibraryPath;
    const label = activeLibraryPath ? nameOf(activeLibraryPath) : 'No library';

    const renderBody = () => {
        if (isGuest) return <ScreenNotice Icon={Lock} title="Only looking around"><p>Sign in to clean up this library.</p></ScreenNotice>;
        if (!activeLibraryPath) return <ScreenNotice Icon={ScanSearch} title="No library open"><p>Open a library to clean it up.</p></ScreenNotice>;
        if (!canEdit(activeLibraryPath)) return <ScreenNotice Icon={Lock} title="Only looking around"><p>This device may not change this library. That is set on the computer that runs YAVAM.</p></ScreenNotice>;
        if (loading) return <ScreenNotice Icon={ScanSearch} title="Waiting for the scan"><p>Every package has to be read before anything can be suggested.</p></ScreenNotice>;
        if (!isLibraryKnown) return <ScanUnfinished />;
        return <CleanupWorkspace key={activeLibraryPath} libraryPath={activeLibraryPath} privacy={privacy} />;
    };

    return (
        <main aria-label="Cleanup" className="flex-1 min-h-0 flex flex-col">
            <header className="shrink-0 flex items-center gap-3 px-3 md:px-6 py-2.5 md:py-3">
                {isPhone && <LibrarySwitcher />}
                <div className="min-w-0 flex-1">
                    <h1 className="text-2xl md:text-[30px] leading-9 font-semibold text-content">Cleanup</h1>
                    <p className="truncate text-sm text-soft" title={activeLibraryPath}>{label} · {countOf(packages.length, 'package')}</p>
                </div>
                <button onClick={() => void scanPackages('requested')} disabled={loading || !canEdit(activeLibraryPath)} aria-label="Scan again" title="Scan again" className="w-10 h-10 shrink-0 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10 disabled:opacity-40"><RefreshCw size={18} /></button>
            </header>
            {renderBody()}
        </main>
    );
};
