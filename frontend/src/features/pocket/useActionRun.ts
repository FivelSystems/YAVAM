import { useCallback, useEffect, useRef, useState } from 'react';
import { useJobs } from '../../context/JobsContext';
import { useSelectionContext } from '../../context/SelectionContext';
import { useToasts } from '../../context/ToastContext';
import { ActionMode, PlanCopy, PlanRow, startAction, startDownload } from '../../services/actions';
import { Job } from '../../services/jobs';
import { describeBackendError } from '../../utils/passwordRules';
import { isActive } from '../jobs/describeJob';
import { usePocket } from './PocketContext';
import { Content, offerKey } from './pocketContent';
import { doneCopies, runningCopies } from './planRows';
import { PlanView } from './useActionPlan';

type Phase =
    | { name: 'choose' | 'confirm' | 'starting' }
    | { name: 'running'; jobId: string; mode: ActionMode; copies: PlanCopy[] }
    | { name: 'done'; job: Job; mode: ActionMode; done: PlanCopy[] };

/** Everything in the pocket that stands for these copies. */
const contentOf = (copies: PlanCopy[], rows: PlanRow[]): Content => copies.flatMap(copy => {
    const row = rows.find(({ copies: own }) => own.some(({ key }) => key === copy.key));
    const online = row?.package.online;
    return online ? [offerKey(online.resourceId)] : [copy.filePath, row?.package.filePath ?? copy.filePath];
});

/** Starts what was chosen and follows it while the window stays open. */
export const useActionRun = (action: PlanView['action'], onClose: () => void) => {
    const { clearFromPocket } = usePocket();
    const { isSelecting, clearSelection } = useSelectionContext();
    const { addToast } = useToasts();
    const { jobs, showInWindow } = useJobs();
    const [phase, setPhase] = useState<Phase>({ name: 'choose' });
    const rows = useRef<PlanRow[]>([]);

    const endSelection = useCallback(() => { if (isSelecting) clearSelection(); }, [isSelecting, clearSelection]);

    const running = phase.name === 'running' ? phase : null;
    const job = running ? jobs.find(({ id }) => id === running.jobId) : undefined;

    useEffect(() => {
        if (!running || !job || isActive(job)) return;
        const isHalfArchive = running.mode === 'download' && (job.isStopped || job.failures.length > 0);
        const done = isHalfArchive ? [] : running.mode === 'download' ? running.copies : doneCopies(running.copies, job);
        clearFromPocket(contentOf(done, rows.current));
        if (done.length > 0) endSelection();
        // Nothing was saved when a download is stopped, so the choices are still waiting.
        setPhase(isHalfArchive && job.failures.length === 0 ? { name: 'choose' } : { name: 'done', job, mode: running.mode, done });
    }, [running, job, clearFromPocket, endSelection]);

    useEffect(() => () => showInWindow(null), [showInWindow]);

    /** Lets the work go on without the window. */
    const leave = useCallback(() => {
        if (running) {
            clearFromPocket(contentOf(running.copies, rows.current));
            endSelection();
        }
        onClose();
    }, [running, clearFromPocket, endSelection, onClose]);

    const run = async () => {
        if (!action) return;
        const { mode, request, plan } = action;
        const going = runningCopies(plan.rows);
        const copies = going.map(({ copy }) => copy);
        const keys = copies.map(({ key }) => key);
        rows.current = plan.rows;
        setPhase({ name: 'starting' });
        try {
            let jobId: string;
            if (mode === 'download') {
                const result = await startDownload(request, keys);
                if (result === 'cancelled') {
                    setPhase({ name: 'choose' });
                    return;
                }
                if (result === 'handed-over') {
                    clearFromPocket(contentOf(copies, plan.rows));
                    endSelection();
                    addToast('Your browser is saving the download', 'success');
                    onClose();
                    return;
                }
                jobId = result.jobId;
            } else {
                jobId = await startAction(request, keys);
            }
            // Downloads take a while, so they report in the corner from the start.
            if (going.some(({ row }) => row.package.online)) {
                clearFromPocket(contentOf(copies, plan.rows));
                endSelection();
                onClose();
                return;
            }
            showInWindow(jobId);
            setPhase({ name: 'running', jobId, mode, copies });
        } catch (error) {
            addToast(describeBackendError(error), 'error');
            setPhase({ name: 'choose' });
        }
    };

    return { phase, job, run, leave, askFirst: () => setPhase({ name: 'confirm' }), goBack: () => setPhase({ name: 'choose' }) };
};
