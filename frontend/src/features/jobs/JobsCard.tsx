import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { AlertTriangle, ChevronDown, Clock, Square } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PercentRing } from '../../components/ui/PercentRing';
import { Toast, ToastBody, ToastItem } from '../../components/ui/Toast';
import { useJobs } from '../../context/JobsContext';
import { Job } from '../../services/jobs';
import { NamePrivacy, shownFileName } from '../../utils/shownName';
import { percentDone, progressNote, timeLeft, titleOf } from './describeJob';

const DETAILS_KEY = 'jobDetailsOpen';
const STOP_ICON = <Square size={11} fill="currentColor" />;

const overallPercent = (jobs: Job[]) => {
    if (jobs.length === 1) return percentDone(jobs[0]);
    const bytes = jobs.reduce((sum, job) => sum + job.bytes, 0);
    return bytes === 0 ? 0 : Math.min(100, Math.round((jobs.reduce((sum, job) => sum + job.bytesDone, 0) / bytes) * 100));
};

/** One of several jobs, with its own way to stop it. */
export const JobLine = ({ job, note = progressNote(job), onStop }: { job: Job; note?: string; onStop?: () => void }) => (
    <li className="flex items-center gap-3 min-h-[52px] px-2 py-1.5 rounded-xl bg-content/5">
        {job.state === 'waiting'
            ? <span className="w-[38px] h-[38px] shrink-0 grid place-items-center rounded-full border-2 border-dashed border-line-strong text-soft"><Clock size={17} /></span>
            : <PercentRing percent={percentDone(job)} className="!w-[38px] !h-[38px] !p-1 [&>span]:!text-xs [&>span]:!leading-[30px]">{percentDone(job)}</PercentRing>}
        <span className="flex-1 min-w-0">
            <b className="block font-display text-sm leading-[19px] font-medium text-content [overflow-wrap:anywhere]">{titleOf(job)}</b>
            <small className="block text-[13px] leading-[17px] text-soft tabular-nums">{note}</small>
        </span>
        {onStop && (
            <button
                aria-label={`${job.state === 'waiting' ? 'Cancel' : 'Stop'} ${titleOf(job)}`}
                title={job.state === 'waiting' ? 'Cancel' : 'Stop'}
                disabled={job.state === 'stopping'}
                onClick={onStop}
                className="w-10 h-10 md:w-8 md:h-8 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10 disabled:opacity-40"
            >
                {STOP_ICON}
            </button>
        )}
    </li>
);

const SingleJob = ({ job, privacy, onStop }: { job: Job; privacy: NamePrivacy; onStop: () => void }) => (
    <div className="mt-2 ml-3.5 pr-1.5 pb-1 grid gap-2">
        <div className="min-w-0">
            <p className="truncate font-display text-sm font-medium text-content">{job.current ? shownFileName(job.current, privacy) : 'Getting ready'}</p>
            {timeLeft(job) && <p className="text-[13px] text-soft">{timeLeft(job)}</p>}
        </div>
        <div className="flex items-center gap-3">
            <span className="flex-1 text-[13px] font-semibold text-warning">
                {job.failures.length > 0 && <span className="inline-flex items-center gap-1.5"><AlertTriangle size={13} />{job.failures.length.toLocaleString()} left out</span>}
            </span>
            <Button size="sm" variant="secondary" className="max-md:h-[42px]" icon={STOP_ICON} disabled={job.state === 'stopping'} onClick={onStop}>Stop</Button>
        </div>
    </div>
);

/** All running work in one card. Made small it leaves a ring, so it can always be found again. */
export const JobsCard = ({ privacy }: { privacy: NamePrivacy }) => {
    const { activeJobs, stopJob, windowJobId } = useJobs();
    const jobs = activeJobs.filter(({ id }) => id !== windowJobId);
    const [isSmall, setIsSmall] = useState(false);
    const [hasDetails, setHasDetails] = useState(() => localStorage.getItem(DETAILS_KEY) !== 'false');
    const newest = jobs[jobs.length - 1]?.id;

    useEffect(() => { if (newest) setIsSmall(false); }, [newest]);

    if (jobs.length === 0) return null;
    const percent = overallPercent(jobs);
    const ring = <>{percent}<small className="text-[9px] text-soft">%</small></>;

    if (isSmall) {
        return (
            <motion.button
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                aria-label={`Show running work, ${percent}%`}
                title="Show running work"
                onClick={() => setIsSmall(false)}
                className="pointer-events-auto rounded-full"
            >
                <PercentRing percent={percent}>{ring}</PercentRing>
            </motion.button>
        );
    }

    const [first] = jobs;
    const isSingle = jobs.length === 1;
    const waiting = jobs.filter(({ state }) => state === 'waiting').length;
    const toast: ToastItem = {
        id: 'jobs', type: 'progress',
        message: isSingle ? titleOf(first) : `${jobs.length} jobs`,
        note: isSingle ? progressNote(first) : `${jobs.length - waiting} running${waiting > 0 ? `, ${waiting} waiting` : ''}`,
    };
    const toggleDetails = () => {
        localStorage.setItem(DETAILS_KEY, String(!hasDetails));
        setHasDetails(!hasDetails);
    };
    const detailsLabel = hasDetails ? 'Hide details' : 'Show details';

    return (
        <Toast toast={toast} onRemove={() => setIsSmall(true)}>
            <ToastBody
                toast={toast}
                percent={percent}
                onRemove={() => setIsSmall(true)}
                closeLabel="Make small. The work goes on"
                controls={(
                    <button onClick={toggleDetails} aria-expanded={hasDetails} aria-label={detailsLabel} title={detailsLabel} className="w-10 h-10 md:w-[30px] md:h-[30px] grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10">
                        <ChevronDown size={17} className={clsx('transition-transform duration-300 ease-spring', hasDetails && 'rotate-180')} />
                    </button>
                )}
            >
                {hasDetails && (isSingle
                    ? <SingleJob job={first} privacy={privacy} onStop={() => stopJob(first.id)} />
                    : <ul className="grid gap-1.5 mt-2 ml-3.5 pr-1.5 pb-1">{jobs.map(job => <JobLine key={job.id} job={job} onStop={() => stopJob(job.id)} />)}</ul>)}
            </ToastBody>
        </Toast>
    );
};
