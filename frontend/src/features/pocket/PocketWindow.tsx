import { ReactNode, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { AlertTriangle, ChevronsDownUp, ChevronsUpDown, HelpCircle, Loader2, PocketKnife } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { SidePanel } from '../../components/ui/SidePanel';
import { Toggle } from '../../components/ui/Toggle';
import { toneStyle } from '../../components/ui/toneStyle';
import { useJobs } from '../../context/JobsContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { useScreenContext } from '../../context/ScreenContext';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { ActionMode, PlanRow } from '../../services/actions';
import { isHost } from '../../services/host';
import { isOwnUseUnknown } from '../../services/ownFiles';
import { listed } from '../../utils/listed';
import { countOf } from '../../utils/countOf';
import { formatBytes } from '../../utils/format';
import { OwnFilesGap } from '../own-files/OwnFilesGap';
import { CardPrivacy } from '../library/components/card/cardTypes';
import { ActionCards } from './components/ActionCards';
import { EmptyPocket, JobInWindow, JobResult } from './components/ActionProgress';
import { isOver, LimitMeters, OverLimit } from './components/DownloadLimits';
import { LibraryPicker } from './components/LibraryPicker';
import { PackageInfo } from './components/PackageInfo';
import { RemovalConfirm } from './components/RemovalConfirm';
import { ContentWall, OutcomeWall } from './components/TileWall';
import { countDependencies, describePlan, modeLabel, MODES, shownPlanName } from './actionWords';
import { isAlreadyThere, isRunning, runningCopies } from './planRows';
import { OpenAction, usePocket } from './PocketContext';
import { addContent, contentId, offerKey, removeContent } from './pocketContent';
import { useActionPlan } from './useActionPlan';
import { useActionRun } from './useActionRun';
import { useFoldedCards } from './useFoldedCards';

const TEXT_BUTTON = 'shrink-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent-text hover:underline max-md:min-h-10';

const Note = ({ Icon, children, action }: { Icon: typeof PocketKnife; children: ReactNode; action?: ReactNode }) => (
    <p className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-content/5 text-[13px] text-soft">
        <Icon size={17} className="shrink-0 text-accent-text" />
        <span className="flex-1 min-w-0">{children}</span>
        {action}
    </p>
);

const useAllowedModes = (): ActionMode[] => {
    const { libraries } = useLibraryContext();
    const { canEdit, canDownload } = useLibraryAccess();
    return useMemo(() => {
        const edits = libraries.some(canEdit);
        const downloads = libraries.some(canDownload);
        const changing: ActionMode[] = edits ? ['enable', 'disable', ...(downloads ? ['install' as const] : [])] : [];
        const saving: ActionMode[] = downloads ? ['download'] : [];
        const order = isHost() ? [...changing, ...saving] : [...saving, ...changing];
        return edits ? [...order, 'delete'] : order;
    }, [libraries, canEdit, canDownload]);
};

const ActionSession = ({ opened, privacy }: { opened: OpenAction; privacy: CardPrivacy }) => {
    const { pocket, dropFromPocket, clearFromPocket, closeAction, actOn } = usePocket();
    const { nameOf } = useLibraryContext();
    const { stopJob, continueJob } = useJobs();
    const { setScreen } = useScreenContext();
    const allowed = useAllowedModes();
    const [isStarted, setIsStarted] = useState(false);
    const [info, setInfo] = useState<{ row: string; button: HTMLElement } | null>(null);

    const content = opened.isPocket ? pocket : opened.content;
    const { choices, view, error, choose, isPlanning, hasDependencies, isLeftOut, hasOwnPicks } = useActionPlan(content, opened, isStarted);
    const action = view?.action ?? null;
    const { phase, job, run, leave, askFirst, goBack } = useActionRun(action, closeAction);
    const { isFolded, toggleFold, foldAll } = useFoldedCards();
    useEffect(() => setIsStarted(phase.name === 'starting' || phase.name === 'running' || phase.name === 'done'), [phase.name]);

    const mode = choices.mode;
    const rows = action?.plan.rows ?? [];
    const going = runningCopies(rows);
    const goingPackages = rows.filter(isRunning).length;
    const limits = action?.plan.limits ?? [];
    const exceeded = limits.filter(isOver);
    const size = formatBytes(going.reduce((sum, { copy }) => sum + copy.size, 0), 1);
    const isEmpty = content.length === 0;
    const isReviewing = phase.name === 'choose' && !isEmpty;

    const known = useMemo(() => {
        const ids = new Set<string>();
        for (const row of view?.look.rows ?? []) {
            ids.add(contentId(offerKey(row.key)));
            for (const { filePath } of row.copies) ids.add(contentId(filePath));
        }
        return ids;
    }, [view?.look]);
    const lost = view && !isEmpty ? content.filter(key => !known.has(contentId(key))) : [];
    const others = opened.isPocket ? [] : removeContent(pocket, content);
    const foldable = action?.families.filter(({ dependencies }) => dependencies.length > 0).map(({ root }) => root.key) ?? [];
    const isAllFolded = foldable.length > 0 && foldable.every(isFolded);

    const takeOut = (row: PlanRow) => {
        const ids = new Set([offerKey(row.key), row.package.filePath, ...row.copies.map(({ filePath }) => filePath)].map(contentId));
        clearFromPocket(pocket.filter(key => ids.has(contentId(key))));
    };

    const total = view?.look.rows.length ?? content.length;
    const heading = phase.name === 'confirm' ? 'Please confirm'
        : isEmpty && opened.isPocket ? 'Pocket'
        : opened.isPocket ? `${countOf(total, 'package')} in your pocket`
        : view && total === 1 ? shownPlanName(view.look.rows[0].package, privacy)
        : countOf(total, 'package');

    const summary = (() => {
        if (!action) return '';
        const roots = rows.filter(({ parent }) => !parent);
        const leftOut = roots.filter(row => !isRunning(row)).length;
        const held = rows.filter(row => row.parent && isAlreadyThere(row)).length;
        return [
            action.mode !== 'download' && action.targets.length === 0 && going.length === 0 ? 'Pick at least one library' : countOf(goingPackages, 'package'),
            going.length !== goingPackages && countOf(going.length, 'file'),
            going.length > 0 && (action.mode === 'delete' || action.mode === 'install' || action.mode === 'download') && size,
            leftOut > 0 && `${leftOut.toLocaleString()} of ${countOf(roots.length, 'package')} not included`,
            held > 0 && `${countDependencies(held)} already installed`,
        ].filter(Boolean).join(' · ');
    })();

    const missing = rows.reduce((sum, row) => sum + row.missing, 0);
    const unscanned = action && (action.mode === 'delete' || action.mode === 'disable') ? action.plan.unscanned : [];
    const isTakingAway = action?.mode === 'delete' || action?.mode === 'disable';
    const ownFiles = action?.plan.ownFiles ?? '';
    const knowsOwnFiles = ownFiles !== '' && ownFiles !== 'off';
    const dependencyNote = choices.exceptions.size > 0 ? `Different for ${countOf(choices.exceptions.size, 'package')}`
        : isTakingAway && !choices.includesUsed && choices.includesDependencies && isOwnUseUnknown(ownFiles) ? 'Left out until your own files are read'
        : mode === 'delete' && !choices.includesUsed ? 'Only those nothing else uses'
        : choices.includesDependencies ? 'For every package' : 'Left out for every package';

    const infoRow = info && rows.find(({ key }) => key === info.row);
    const infoPlace = info?.button.getBoundingClientRect();
    const openInfo = (row: PlanRow, button: HTMLElement) => setInfo(previous => (previous?.row === row.key ? null : { row: row.key, button }));

    const body = (() => {
        if (phase.name === 'starting' || phase.name === 'running') {
            return <JobInWindow job={job} privacy={privacy} onStop={() => job && stopJob(job.id)} onBackground={leave} />;
        }
        if (phase.name === 'done') {
            return (
                <JobResult
                    job={phase.job} mode={phase.mode} done={phase.done} leftInPocket={opened.isPocket ? pocket.length : 0} privacy={privacy}
                    onClose={closeAction} onRetry={() => { continueJob(phase.job.id); closeAction(); }}
                />
            );
        }
        if (isEmpty) return <EmptyPocket onBrowse={() => { closeAction(); setScreen('library'); }} />;
        if (phase.name === 'confirm' && action?.plan.removal) {
            return (
                <>
                    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar"><RemovalConfirm plan={action.plan} privacy={privacy} /></div>
                    <footer className="shrink-0 flex flex-wrap justify-end gap-3 px-5 md:px-7 py-4">
                        <Button autoFocus variant="secondary" onClick={goBack}>Go back</Button>
                        <Button variant="dangerFill" disabled={isPlanning || going.length === 0} onClick={run}>Move {countOf(going.length, 'file')} to the Recycle Bin</Button>
                    </footer>
                </>
            );
        }
        if (!view) {
            return error
                ? <p role="alert" className="flex-1 grid place-content-center px-6 text-center text-soft">{error}</p>
                : <div role="status" aria-label="Looking at the packages" className="flex-1 grid place-content-center"><Loader2 size={26} className="animate-spin text-accent-text" /></div>;
        }
        return (
            <>
                <div className="flex-1 min-h-0 flex flex-col md:flex-row max-md:overflow-y-auto custom-scrollbar">
                    <SidePanel
                        className="md:ml-3.5"
                        footer={action && (
                            <>
                                {(action.mode === 'delete' || action.mode === 'disable') && <Toggle size="sm" checked={choices.includesUsed} onChange={choose.used} label={knowsOwnFiles ? 'Even if others or your own files use them' : 'Even if others depend on them'} ariaLabel={knowsOwnFiles ? 'Even if other packages or your own files use them' : 'Even if other packages depend on them'} />}
                                <Toggle size="sm" checked={choices.includesDependencies} onChange={choose.allDependencies} label="Include dependencies" description={dependencyNote} />
                            </>
                        )}
                    >
                        <ActionCards rows={view.look.rows} chosen={mode} allowed={allowed} onChoose={next => { setInfo(null); choose.mode(next); }} />
                        {allowed.length === 0 && <p className="max-md:px-4 text-sm text-soft">This device may only look at these libraries.</p>}
                        {action && (
                            <div className="grid gap-3.5 max-md:px-4 max-md:py-3.5">
                                {action.mode === 'download'
                                    ? limits.length > 0 && <LimitMeters limits={limits} />
                                    : <LibraryPicker label={MODES[action.mode].pickLibraries} look={view.look} content={content} selected={choices.targets ?? action.targets} onChange={choose.targets} allowsEmpty={action.mode === 'install'} />}
                                {missing > 0 && <p className="px-1 text-[13px] text-muted">{countDependencies(missing)} {missing === 1 ? 'is' : 'are'} missing from your libraries, so {missing === 1 ? 'it' : 'they'} cannot be included.</p>}
                                {exceeded.length > 0 && <OverLimit plan={action.plan} isPocket={opened.isPocket} onSkipDependencies={() => choose.allDependencies(false)} onKeepFitting={choose.onlyFitting} />}
                            </div>
                        )}
                    </SidePanel>
                    <div className={clsx('md:flex-1 min-w-0 md:overflow-y-auto custom-scrollbar grid grid-cols-1 content-start gap-3.5 px-4 md:px-6 py-2.5 md:pb-8 max-md:flex-1', isPlanning && 'opacity-80')} style={mode ? toneStyle(MODES[mode].tone) : undefined}>
                        {error && <p role="alert" className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-danger/15 text-[13px] text-content"><AlertTriangle size={17} className="shrink-0 text-danger" />{error}</p>}
                        {unscanned.length > 0 && <Note Icon={HelpCircle}>{listed(unscanned.map(nameOf))} {unscanned.length === 1 ? 'was' : 'were'} never scanned to the end, so more packages may depend on these than shown.</Note>}
                        {isTakingAway && <OwnFilesGap state={ownFiles} what={total === 1 ? 'this package' : 'these packages'} />}
                        {others.length > 0 && (
                            <Note Icon={PocketKnife} action={<button className={TEXT_BUTTON} onClick={() => actOn(mode ?? 'enable', addContent(content, others), { includesDependencies: choices.includesDependencies, cleanup: opened.cleanup })}>Include {others.length === 1 ? 'it' : 'them'}</button>}>
                                {others.length === 1 ? 'Another package is in your pocket. It is' : `${others.length.toLocaleString()} other packages are in your pocket. They are`} not part of this.
                            </Note>
                        )}
                        {lost.length > 0 && (
                            <Note Icon={HelpCircle} action={opened.isPocket && <button className={TEXT_BUTTON} onClick={() => clearFromPocket(lost)}>Take {lost.length === 1 ? 'it' : 'them'} out</button>}>
                                {countOf(lost.length, 'package')} cannot be found right now. {lost.length === 1 ? 'It was' : 'They were'} moved or deleted, or the library is not open.
                            </Note>
                        )}
                        {action
                            ? <OutcomeWall key={action.mode} action={action} privacy={privacy} isFolded={isFolded} onFold={toggleFold} hasDependencies={hasDependencies} isLeftOut={isLeftOut} onToggle={choose.row} onToggleDependencies={choose.dependenciesOf} onOpenInfo={openInfo} onTakeOut={opened.isPocket ? takeOut : undefined} />
                            : <ContentWall rows={view.look.rows} privacy={privacy} onTakeOut={opened.isPocket ? takeOut : undefined} />}
                    </div>
                </div>
                <footer className="shrink-0 flex items-center gap-3 px-4 md:px-7 py-3 md:py-4 max-md:flex-wrap max-md:border-t max-md:border-line/60 max-md:pb-[calc(12px+env(safe-area-inset-bottom))]">
                    <div className="flex-1 min-w-0 max-md:basis-full md:min-h-[60px] grid content-center">
                        {action ? (
                            <>
                                {exceeded.length > 0
                                    ? <b className="text-[15px] leading-[21px] text-warning">{exceeded.map(({ library, used, limit }) => `${(used - limit).toLocaleString()} too many for ${nameOf(library)}`).join(', ')}</b>
                                    : <b aria-live="polite" className="font-display text-[15px] leading-[21px] font-semibold text-content">{describePlan(action.mode, rows, nameOf)}</b>}
                                <small className="truncate text-[13px] text-soft">{summary}</small>
                            </>
                        ) : <small className="text-[13px] text-soft">{formatBytes(view.look.rows.reduce((sum, row) => sum + row.package.size, 0), 1)} in total</small>}
                    </div>
                    <Button variant="secondary" className="max-md:flex-1" onClick={closeAction}>{opened.isPocket ? 'Keep browsing' : 'Cancel'}</Button>
                    {action && (
                        <Button
                            variant={action.mode === 'delete' ? 'dangerFill' : 'primary'}
                            className="max-md:flex-[2]"
                            disabled={isPlanning || Boolean(error) || going.length === 0 || exceeded.length > 0}
                            onClick={action.mode === 'delete' ? askFirst : run}
                        >
                            {action.mode === 'download' && isHost() ? 'Save' : modeLabel(action.mode)}{goingPackages > 0 && ` ${countOf(goingPackages, 'package')}`}{(action.mode === 'delete' || (action.mode === 'download' && isHost())) && '…'}
                        </Button>
                    )}
                </footer>
            </>
        );
    })();

    return (
        <Modal
            isOpen
            size="full"
            isFlush
            isPersistent={isReviewing && hasOwnPicks}
            className="md:!max-w-[1320px] md:!max-h-[820px] bg-glow"
            title={heading}
            headerActions={isReviewing && (
                <>
                    {foldable.length > 0 && (
                        <button className={TEXT_BUTTON} aria-label={isAllFolded ? 'Unfold all dependencies' : 'Fold all dependencies'} onClick={() => foldAll(!isAllFolded)}>
                            {isAllFolded ? <ChevronsUpDown size={16} /> : <ChevronsDownUp size={16} />}<span className="max-md:hidden">{isAllFolded ? 'Unfold all' : 'Fold all'}</span>
                        </button>
                    )}
                    {opened.isPocket && <button className={TEXT_BUTTON} onClick={() => dropFromPocket(pocket)}>Empty pocket</button>}
                </>
            )}
            onClose={phase.name === 'confirm' ? goBack : phase.name === 'starting' ? () => undefined : leave}
        >
            <div className="h-full flex flex-col">{body}</div>
            {isReviewing && action && infoRow && info && infoPlace && (
                <PackageInfo
                    key={infoRow.key} row={infoRow} trigger={info.button} anchor={{ x: infoPlace.left, y: infoPlace.bottom + 6 }} mode={action.mode} privacy={privacy}
                    sharedBy={action.families.filter(({ dependencies }) => dependencies.some(({ key }) => key === infoRow.key)).map(({ root }) => root.package)}
                    onToggle={choose.row} onToggleCopy={choose.copy} onClose={() => setInfo(null)}
                />
            )}
        </Modal>
    );
};

/** The window every bulk action goes through: what to do, where, and exactly which files it reaches. */
export const PocketWindow = ({ privacy }: { privacy: CardPrivacy }) => {
    const { openAction } = usePocket();
    const [session, setSession] = useState({ opened: openAction, number: 0 });
    if (session.opened !== openAction) setSession(({ number }) => ({ opened: openAction, number: number + 1 }));
    return openAction && <ActionSession key={session.number} opened={openAction} privacy={privacy} />;
};
