import { CSSProperties, useState } from 'react';
import { AlertTriangle, Loader2, Lock, RefreshCw, Repeat2, ScanSearch } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { SidePanel } from '../../components/ui/SidePanel';
import { toneStyle } from '../../components/ui/toneStyle';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useSelectionContext } from '../../context/SelectionContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { CleanupKind, CleanupReason, VarPackage } from '../../types';
import { formatBytes } from '../../utils/format';
import { countOf } from '../../utils/countOf';
import { useAuth } from '../auth/AuthContext';
import { describeBackendError } from '../../utils/passwordRules';
import { RowPrivacy } from '../library/components/RelationRow';
import { usePocket } from '../pocket/PocketContext';
import { offerKey } from '../pocket/pocketContent';
import { OwnFilesGap } from '../own-files/OwnFilesGap';
import { ScreenNotice } from '../../components/common/ScreenNotice';
import { AvailableOnlineGate } from './components/AvailableOnlineGate';
import { CleanupHeader } from './components/CleanupHeader';
import { FindingList } from './components/FindingList';
import { KeepRulePicker } from './components/KeepRulePicker';
import { KindPicker } from './components/KindPicker';
import { findingsOf, Need, NeedPicker } from './components/NeedPicker';
import { Finding } from './cleanupFindings';
import { CLEANUP_KINDS } from './kinds';
import { useCleanupSelection } from './useCleanupSelection';

const TEXT_BUTTON = 'font-semibold text-accent-text enabled:hover:underline disabled:opacity-40 max-md:min-h-9';

const reasonOf = (finding: Finding): CleanupReason => (finding.kind === 'online' && finding.isNeeded ? 'online-needed' : finding.kind);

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
    const { nameOf } = useLibraryContext();
    const { actOn } = usePocket();
    const { setContextMenu } = useSelectionContext();
    const isPhone = useIsPhone();
    const selection = useCleanupSelection(packages, libraryPath);
    const { findings, isPicked, pick, ignoredCount, clearIgnored, online, replaceable } = selection;
    const takenDown = online.result?.takenDown?.length ?? 0;
    const [chosenKind, setChosenKind] = useState<CleanupKind | null>(null);
    const kind = chosenKind ?? CLEANUP_KINDS.find(({ id }) => findings.byKind[id].length > 0)?.id ?? 'duplicate';
    const [chosenNeed, setChosenNeed] = useState<Need | null>(null);
    const ofKind = findings.byKind[kind];
    const need = chosenNeed ?? (ofKind.length > 0 && ofKind.every(finding => finding.isNeeded) ? 'needed' : 'free');
    const shown = kind === 'online' ? findingsOf(need, ofKind) : ofKind;
    const { label, help, tone } = CLEANUP_KINDS.find(({ id }) => id === kind)!;
    const picked = ofKind.filter(isPicked);
    const shownPicked = shown.filter(isPicked).length;
    const staying = shown.length - shownPicked;
    const pickedBytes = picked.reduce((sum, finding) => sum + finding.pkg.size, 0);
    const disabled = shown.filter(({ pkg }) => !pkg.isEnabled);
    const showMenu = (pkg: VarPackage, position: { x: number; y: number }) => setContextMenu({ open: true, ...position, pkg, mode: isPhone ? 'sheet' : 'anchored' });
    const list = <FindingList key={`${kind} ${need}`} kind={kind} shown={shown} selection={selection} privacy={privacy} onShowMenu={showMenu} />;

    /** Only the open section, which stays open afterwards even when nothing is left in it. */
    const review = () => {
        setChosenKind(kind);
        actOn('delete', picked.map(({ pkg }) => pkg.filePath), { cleanup: Object.fromEntries(picked.map(finding => [finding.pkg.filePath, reasonOf(finding)])) });
    };

    if (selection.error) {
        return <ScreenNotice Icon={AlertTriangle} title="This did not work"><p>{describeBackendError(selection.error)}</p><Button onClick={selection.retry}>Try again</Button></ScreenNotice>;
    }
    if (!selection.answer) return <div role="status" aria-label="Looking for things to clean up" className="h-full grid place-content-center"><Loader2 size={28} className="animate-spin text-accent-text" /></div>;
    if (!selection.answer.isScanned) return <ScanUnfinished />;

    return (
        <>
            <div className="flex-1 min-h-0 flex flex-col md:flex-row max-md:overflow-y-auto custom-scrollbar">
                <SidePanel
                    className="md:ml-6"
                    footer={shown.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-soft tabular-nums">
                            <span className="flex-1 whitespace-nowrap">
                                <b className="text-content">{shownPicked.toLocaleString()}</b> to delete, <b className="text-content">{staying.toLocaleString()}</b> {staying === 1 ? 'stays' : 'stay'}
                            </span>
                            {/* Marking every duplicate at once would leave no copy of anything. */}
                            {kind === 'online' && disabled.length > 0 && <button className={TEXT_BUTTON} onClick={() => pick(disabled, true)}>Mark disabled</button>}
                            {kind !== 'duplicate' && <button className={TEXT_BUTTON} disabled={staying === 0} onClick={() => pick(shown, true)}>Mark all</button>}
                            <button className={TEXT_BUTTON} disabled={shownPicked === 0} onClick={() => pick(shown, false)}>Keep all</button>
                        </div>
                    )}
                >
                    <KindPicker selection={selection} libraryName={nameOf(libraryPath)} active={kind} onPick={setChosenKind} />
                    <div className="grid grid-cols-1 gap-3.5 max-md:px-4 max-md:py-2.5 md:px-1 md:pt-1 empty:hidden">
                        {ofKind.length > 0 && <p className="text-[13.5px] leading-5 text-soft">{help}</p>}
                        {(kind === 'obsolete' || kind === 'online') && ofKind.length > 0 && selection.answer.areOwnFilesUnread && <OwnFilesGap state="partial" what="these packages" />}
                        {kind === 'duplicate' && shown.length > 0 && <KeepRulePicker selection={selection} />}
                        {kind === 'online' && ofKind.length > 0 && <NeedPicker online={ofKind} need={need} onChoose={setChosenNeed} />}
                        {kind === 'online' && need === 'needed' && shown.length > 0 && (
                            <p className="text-[13.5px] leading-5 text-warning">What depends on these will not work properly until you download them again. The last step says how many packages that is.</p>
                        )}
                        {kind === 'online' && online.result && online.result.otherCount > 0 && (
                            <p className="text-[13.5px] leading-5 text-muted">{countOf(online.result.otherCount, 'more package')} {online.result.otherCount === 1 ? 'is' : 'are'} on the VaM Hub too, but not as the same free file, so {online.result.otherCount === 1 ? 'it is' : 'they are'} not listed.</p>
                        )}
                        {kind === 'online' && takenDown > 0 && (
                            <p className="text-[13.5px] leading-5 text-warning">{countOf(takenDown, 'package')} {takenDown === 1 ? 'was' : 'were'} taken down from the VaM Hub, so you could not download {takenDown === 1 ? 'it' : 'them'} again there. {takenDown === 1 ? 'It is' : 'They are'} not listed.</p>
                        )}
                        {kind === 'corrupt' && shown.length > 0 && online.isOnline && (online.result
                            ? replaceable.length > 0 && <Button variant="secondary" icon={<Repeat2 size={17} />} onClick={() => actOn('install', replaceable.map(offerKey), { includesDependencies: false })}>Replace {replaceable.length.toLocaleString()} from the VaM Hub…</Button>
                            : <Button variant="secondary" disabled={online.isAsking} onClick={() => void online.retry()}>{online.isAsking ? 'Looking for replacements…' : 'Look for replacements again'}</Button>
                        )}
                        {ignoredCount > 0 && (
                            <button onClick={clearIgnored} className="text-left text-xs text-accent-text hover:underline">{countOf(ignoredCount, 'package')} never suggested. Suggest again</button>
                        )}
                    </div>
                </SidePanel>
                <div className="md:flex-1 min-w-0 md:overflow-y-auto custom-scrollbar px-4 pt-2 pb-5 md:px-6 md:pb-9 md:[mask-image:linear-gradient(#000_calc(100%-26px),transparent)]" style={toneStyle(tone)}>
                    {kind === 'online' ? <AvailableOnlineGate search={online}>{list}</AvailableOnlineGate> : list}
                </div>
            </div>
            <footer className="shrink-0 flex items-center gap-3 min-h-[62px] md:min-h-[72px] px-3.5 md:px-6 py-2 md:pt-2.5 md:pb-4 max-md:border-t max-md:border-line/60">
                <div className="flex-1 min-w-0">
                    <p aria-live="polite" className="font-display text-sm leading-[19px] md:text-[15px] md:leading-[21px] font-medium text-content">
                        {picked.length === 0 ? `Nothing to delete from ${nameOf(libraryPath)}` : `${countOf(picked.length, 'file')} to delete from ${nameOf(libraryPath)}, ${formatBytes(pickedBytes, 1)}`}
                    </p>
                    <small className="block truncate text-[13px] text-soft">{label}</small>
                </div>
                <Button disabled={picked.length === 0 || selection.isLoading} onClick={review}>Review{picked.length > 0 && ` ${countOf(picked.length, 'file')}`}…</Button>
            </footer>
        </>
    );
};

/** Suggests what could be removed from the open library. Deleting goes through the action window. */
export const CleanupScreen = ({ privacy }: { privacy: RowPrivacy }) => {
    const { activeLibraryPath } = useLibraryContext();
    const { loadedLibraryPath, loading, scanStages } = usePackageContext();
    const { isGuest } = useAuth();
    const { canEdit } = useLibraryAccess();

    // Missing entries would make packages look unused, so a partial scan is not enough.
    const isLibraryKnown = !loading && scanStages.analyzing.done && loadedLibraryPath === activeLibraryPath;

    const renderBody = () => {
        if (isGuest) return <ScreenNotice Icon={Lock} title="Only looking around"><p>Sign in to clean up this library.</p></ScreenNotice>;
        if (!activeLibraryPath) return <ScreenNotice Icon={ScanSearch} title="No library open"><p>Open a library to clean it up.</p></ScreenNotice>;
        if (!canEdit(activeLibraryPath)) return <ScreenNotice Icon={Lock} title="Only looking around"><p>This device may not change this library. That is set on the computer that runs YAVAM.</p></ScreenNotice>;
        if (loading) return <ScreenNotice Icon={ScanSearch} title="Waiting for the scan"><p>Every package has to be read before anything can be suggested.</p></ScreenNotice>;
        if (!isLibraryKnown) return <ScanUnfinished />;
        return <CleanupWorkspace key={activeLibraryPath} libraryPath={activeLibraryPath} privacy={privacy} />;
    };

    return (
        <main aria-label="Cleanup" className="flex-1 min-h-0 flex flex-col" style={{ '--panel': 'var(--bg)' } as CSSProperties}>
            <CleanupHeader />
            {renderBody()}
        </main>
    );
};
