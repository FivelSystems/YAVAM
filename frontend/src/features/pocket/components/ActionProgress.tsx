import { ReactNode } from 'react';
import { PocketKnife } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { PercentRing } from '../../../components/ui/PercentRing';
import { useLibraryContext } from '../../../context/LibraryContext';
import { ActionMode, PlanCopy } from '../../../services/actions';
import { isHost } from '../../../services/host';
import { Job } from '../../../services/jobs';
import { countOf } from '../../../utils/countOf';
import { NamePrivacy, shownFileName } from '../../../utils/shownName';
import { percentDone, progressNote, timeLeft, titleOf } from '../../jobs/describeJob';
import { FailureList } from '../../jobs/JobResultDialog';
import { MODES } from '../actionWords';

/** A short text in the middle of the window, in place of the packages. */
export const WindowMessage = ({ title, children }: { title: string; children: ReactNode }) => (
    <div className="flex-1 min-h-0 overflow-y-auto grid place-items-center px-6 py-8 text-center text-soft">
        <div className="grid gap-3 justify-items-center w-full max-w-md">
            <h3 className="order-[-1] text-2xl font-semibold text-content [overflow-wrap:anywhere]">{title}</h3>
            {children}
        </div>
    </div>
);

export const EmptyPocket = ({ onBrowse }: { onBrowse: () => void }) => (
    <WindowMessage title="Your pocket is empty">
        <span className="order-[-2] w-[84px] h-[84px] grid place-items-center rounded-full bg-accent/15 text-accent-text"><PocketKnife size={34} /></span>
        <p>Put packages in it while you browse, from any library. Then do one thing to all of them at once: enable, disable, install, {isHost() ? 'save as ZIP' : 'download'} or delete.</p>
        <Button onClick={onBrowse}>Browse library</Button>
    </WindowMessage>
);

interface JobInWindowProps {
    job: Job | undefined;
    privacy: NamePrivacy;
    onStop: () => void;
    onBackground: () => void;
}

/** The work that was just started. Closing the window leaves it running. */
export const JobInWindow = ({ job, privacy, onStop, onBackground }: JobInWindowProps) => {
    const percent = job ? percentDone(job) : 0;
    return (
        <WindowMessage title={job ? titleOf(job) : 'Getting ready'}>
            <PercentRing percent={percent} className="order-[-2] scale-150 my-5">{percent}<small className="text-[9px] text-soft">%</small></PercentRing>
            {job && <p className="tabular-nums">{job.state === 'waiting' ? 'Waiting for the other work to finish' : progressNote(job)}{timeLeft(job) && ` · ${timeLeft(job)}`}</p>}
            {job?.current && <p className="max-w-full truncate text-sm font-semibold text-content">{shownFileName(job.current, privacy)}</p>}
            <div className="flex gap-3 mt-2">
                <Button variant="secondary" disabled={!job || job.state === 'stopping'} onClick={onStop}>Stop</Button>
                <Button onClick={onBackground}>Keep browsing</Button>
            </div>
            <p className="text-[13px] text-muted">It goes on in the background.</p>
        </WindowMessage>
    );
};

interface JobResultProps {
    job: Job;
    mode: ActionMode;
    done: PlanCopy[];
    /** How many packages the pocket still holds, if the work was on the pocket. */
    leftInPocket: number;
    privacy: NamePrivacy;
    onClose: () => void;
    onRetry: () => void;
}

/** How the work ended, by library. */
export const JobResult = ({ job, mode, done, leftInPocket, privacy, onClose, onRetry }: JobResultProps) => {
    const { nameOf } = useLibraryContext();
    const { failures } = job;
    const isDownload = mode === 'download';
    const libraries = [...new Set(done.map(({ library }) => library))];
    return (
        <WindowMessage title={failures.length > 0 ? 'Not everything worked' : job.isStopped ? 'Stopped early' : 'Done'}>
            {isDownload
                ? failures.length > 0 || job.isStopped ? <p>The ZIP file was not saved.</p> : <p>Saved <b className="text-content [overflow-wrap:anywhere]">{shownFileName(job.subject, privacy)}</b></p>
                : libraries.map(library => <p key={library}><b className="text-content">{nameOf(library)}</b>: {countOf(done.filter(copy => copy.library === library).length, 'file')} {MODES[mode].done}</p>)}
            {failures.length > 0 && !isDownload && <p>{countOf(failures.length, 'file')} stayed as before:</p>}
            {failures.length > 0 && <div className="w-full max-h-64 overflow-y-auto text-left"><FailureList job={job} privacy={privacy} /></div>}
            {mode === 'delete' && done.length > 0 && <p className="text-[13px] text-muted">Disk space is freed when you empty the Recycle Bin.</p>}
            {leftInPocket > 0 && <p className="text-[13px] text-muted">{countOf(leftInPocket, 'package')} still in your pocket.</p>}
            <div className="flex gap-3 mt-2">
                <Button variant={failures.length > 0 ? 'secondary' : 'primary'} onClick={onClose}>Close</Button>
                {failures.length > 0 && <Button onClick={onRetry}>Try again</Button>}
            </div>
        </WindowMessage>
    );
};
