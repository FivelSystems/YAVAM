import { useCallback, useState } from 'react';
import { Lock, RefreshCw, ScanSearch } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { CleanupKind } from '../../types';
import { formatBytes } from '../../utils/format';
import { countOf } from '../../utils/countOf';
import { useAuth } from '../auth/AuthContext';
import { LibrarySwitcher } from '../layout/LibrarySwitcher';
import { RowPrivacy } from '../library/components/DependencyRow';
import { PlannedRemoval, planRemovals } from './cleanupFindings';
import { CleanupNotice } from './components/CleanupNotice';
import { CleanupProgressModal } from './components/CleanupProgressModal';
import { CleanupReviewModal } from './components/CleanupReviewModal';
import { FindingList } from './components/FindingList';
import { KeepRulePicker } from './components/KeepRulePicker';
import { KindPicker } from './components/KindPicker';
import { CLEANUP_KINDS } from './kinds';
import { useCleanupRun } from './useCleanupRun';
import { useCleanupSelection } from './useCleanupSelection';

interface CleanupWorkspaceProps {
    libraryPath: string;
    privacy: RowPrivacy;
    onReview: (removals: PlannedRemoval[]) => void;
}

const CleanupWorkspace = ({ libraryPath, privacy, onReview }: CleanupWorkspaceProps) => {
    const { libraryPackages: packages } = usePackageContext();
    const selection = useCleanupSelection(packages, libraryPath);
    const { findings, picked, isPicked, pick, ignoredCount, clearIgnored } = selection;
    const [chosenKind, setChosenKind] = useState<CleanupKind | null>(null);
    const kind = chosenKind ?? CLEANUP_KINDS.find(({ id }) => findings.byKind[id].length > 0)?.id ?? 'duplicate';
    const shown = findings.byKind[kind];
    const pickedHere = shown.filter(isPicked).length;
    const pickedBytes = picked.reduce((sum, finding) => sum + finding.pkg.size, 0);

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
                                {kind !== 'duplicate' && <Button variant="ghost" size="sm" disabled={pickedHere === shown.length} onClick={() => pick(shown, true)}>All</Button>}
                                <Button variant="ghost" size="sm" disabled={pickedHere === 0} onClick={() => pick(shown, false)}>{kind === 'duplicate' ? 'Keep all' : 'None'}</Button>
                            </div>
                        </>
                    )}
                    {ignoredCount > 0 && (
                        <button onClick={clearIgnored} className="text-left text-xs text-accent-text hover:underline">{countOf(ignoredCount, 'package')} never suggested. Suggest again</button>
                    )}
                </aside>
                <div className="md:flex-1 min-w-0 md:overflow-y-auto custom-scrollbar px-3 pb-6 md:px-4 md:pr-6 md:pb-10 md:[mask-image:linear-gradient(#000_calc(100%-28px),transparent)]">
                    <FindingList key={kind} kind={kind} selection={selection} libraryPath={libraryPath} privacy={privacy} />
                </div>
            </div>
            <footer className="shrink-0 flex items-center gap-3 mx-3 md:mx-6 mb-1 md:mb-3.5 py-2 pl-5 pr-2 rounded-3xl bg-float shadow-floating">
                <p aria-live="polite" className="flex-1 min-w-0 text-sm text-soft">
                    {picked.length === 0 ? 'Nothing picked' : `${countOf(picked.length, 'file')} to delete, ${formatBytes(pickedBytes, 1)}`}
                </p>
                <Button disabled={picked.length === 0} onClick={() => onReview(planRemovals(picked, packages, findings))}>Review…</Button>
            </footer>
        </>
    );
};

/** Suggests what could be removed from the open library and deletes only what the user confirms. */
export const CleanupScreen = ({ privacy }: { privacy: RowPrivacy }) => {
    const { activeLibraryPath, nameOf } = useLibraryContext();
    const { libraryPackages: packages, setPackages, loadedLibraryPath, loading, scanStages, scanPackages } = usePackageContext();
    const { isGuest } = useAuth();
    const { canEdit } = useLibraryAccess();
    const isPhone = useIsPhone();
    const [removals, setRemovals] = useState<PlannedRemoval[] | null>(null);

    const finish = useCallback((gonePaths: Set<string>) => {
        setPackages(current => current.filter(pkg => !gonePaths.has(pkg.filePath)));
        void scanPackages();
    }, [setPackages, scanPackages]);
    const { progress, start, dismiss } = useCleanupRun(activeLibraryPath, finish);

    const confirm = () => {
        const confirmed = removals ?? [];
        setRemovals(null);
        void start(confirmed);
    };

    // Missing entries would make packages look unused, so a partial scan is not enough.
    const isLibraryKnown = !loading && scanStages.analyzing.done && loadedLibraryPath === activeLibraryPath;
    const label = activeLibraryPath ? nameOf(activeLibraryPath) : 'No library';

    const renderBody = () => {
        if (isGuest) return <CleanupNotice Icon={Lock} title="Only looking around"><p>Sign in to clean up this library.</p></CleanupNotice>;
        if (!activeLibraryPath) return <CleanupNotice Icon={ScanSearch} title="No library open"><p>Open a library to clean it up.</p></CleanupNotice>;
        if (!canEdit(activeLibraryPath)) return <CleanupNotice Icon={Lock} title="Only looking around"><p>This device may not change this library. That is set on the computer that runs YAVAM.</p></CleanupNotice>;
        if (loading) return <CleanupNotice Icon={ScanSearch} title="Waiting for the scan"><p>Every package has to be read before anything can be suggested.</p></CleanupNotice>;
        if (!isLibraryKnown) {
            return (
                <CleanupNotice Icon={ScanSearch} title="The last scan did not finish">
                    <p>Every package has to be read before anything can be suggested.</p>
                    <Button icon={<RefreshCw size={16} />} onClick={() => void scanPackages('requested')}>Scan again</Button>
                </CleanupNotice>
            );
        }
        return <CleanupWorkspace key={activeLibraryPath} libraryPath={activeLibraryPath} privacy={privacy} onReview={setRemovals} />;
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
            <CleanupReviewModal removals={removals} libraryPath={activeLibraryPath} libraryLabel={label} privacy={privacy} onConfirm={confirm} onClose={() => setRemovals(null)} />
            <CleanupProgressModal progress={progress} privacy={privacy} onClose={dismiss} />
        </main>
    );
};
