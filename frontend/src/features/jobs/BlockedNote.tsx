import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { onHostChange } from '../../services/host';
import { fetchUnfinishedJobs, Job, JOBS_CHANGED_EVENT } from '../../services/jobs';
import { titleOf } from './describeJob';

/** Work, of any device, that restarting or closing YAVAM would cut off. Empty while `isWatching` is false. */
export const useUnfinishedJobs = (isWatching = true): Job[] => {
    const [jobs, setJobs] = useState<Job[]>([]);
    useEffect(() => {
        if (!isWatching) {
            setJobs([]);
            return;
        }
        const load = () => { fetchUnfinishedJobs().then(setJobs).catch(() => setJobs([])); };
        load();
        return onHostChange([JOBS_CHANGED_EVENT], load);
    }, [isWatching]);
    return jobs;
};

/** Says what has to end first. Nothing while there is no such work. */
export const BlockedNote = ({ jobs }: { jobs: Job[] }) => {
    if (jobs.length === 0) return null;
    const isOne = jobs.length === 1;
    return (
        <p role="status" className="flex items-start gap-2.5 rounded-xl bg-warning/15 px-3.5 py-3 text-sm text-content">
            <Clock size={17} className="mt-0.5 shrink-0 text-warning" />
            <span>
                <b>{isOne ? titleOf(jobs[0]) : `${jobs.length} jobs`}</b> {isOne ? 'is' : 'are'} not finished. Wait for {isOne ? 'it' : 'them'}, or stop {isOne ? 'it' : 'them'} first.
            </span>
        </p>
    );
};
