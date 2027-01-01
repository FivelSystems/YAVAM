import { Button } from '../../components/ui/Button';
import { ListX } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { useJobs } from '../../context/JobsContext';
import { Job } from '../../services/jobs';
import { countOf } from '../../utils/countOf';
import { NamePrivacy, shownFileName } from '../../utils/shownName';
import { doneWord, TROUBLES } from './describeJob';

export const FailureList = ({ job, privacy }: { job: Job; privacy: NamePrivacy }) => (
    <ul className="grid gap-1.5">
        {job.failures.map(({ key, name, trouble }) => (
            <li key={key} className="px-3.5 py-2 rounded-xl bg-content/5">
                <p className="text-sm font-semibold text-content [overflow-wrap:anywhere]">{shownFileName(name, privacy)}</p>
                <p className="text-[13px] text-soft">{TROUBLES[trouble].short}</p>
            </li>
        ))}
    </ul>
);

/** Which files an ended job left out, and why. */
export const JobResultDialog = ({ privacy }: { privacy: NamePrivacy }) => {
    const { inspectedJob: job, inspectJob, continueJob } = useJobs();
    const close = () => inspectJob(null);
    return (
        <Modal
            isOpen={job !== null}
            onClose={close}
            title={job ? `Not ${doneWord(job)}` : ''} Icon={ListX} tone="warning"
            footer={job && (
                <>
                    <Button variant="secondary" onClick={close}>Close</Button>
                    <Button onClick={() => { close(); continueJob(job.id); }}>Try again</Button>
                </>
            )}
        >
            {job && (
                <div className="grid gap-4 text-sm text-soft">
                    <p>{countOf(job.failures.length, 'file')} stayed as {job.failures.length === 1 ? 'it was' : 'they were'}. {job.finished.toLocaleString()} {job.finished === 1 ? 'was' : 'were'} {doneWord(job)}.</p>
                    <FailureList job={job} privacy={privacy} />
                </div>
            )}
        </Modal>
    );
};
