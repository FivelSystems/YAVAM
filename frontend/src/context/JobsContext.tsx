import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isActive, resultOf } from '../features/jobs/describeJob';
import { EVENTS_MISSED, onHostEvent } from '../services/host';
import { controlJob, fetchJobs, Job, JOBS_CHANGED_EVENT } from '../services/jobs';
import { describeBackendError } from '../utils/passwordRules';
import { useToasts } from './ToastContext';

interface JobsContextType {
    /** Running, waiting and the last ended jobs of this device. */
    jobs: Job[];
    activeJobs: Job[];
    stopJob: (id: string) => void;
    /** Does what an ended job left undone. */
    continueJob: (id: string) => void;
    /** A window shows this job and its result itself, so neither is announced. Null gives it back. */
    showInWindow: (id: string | null) => void;
    windowJobId: string | null;
    /** The ended job whose left out files are shown. */
    inspectedJob: Job | null;
    inspectJob: (id: string | null) => void;
}

const JobsContext = createContext<JobsContextType | undefined>(undefined);

export const JobsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { addToast, showToast, removeToast } = useToasts();
    const [jobs, setJobs] = useState<Job[]>([]);
    const [windowJobId, setWindowJobId] = useState<string | null>(null);
    const [inspectedId, setInspectedId] = useState<string | null>(null);
    const windowJob = useRef<string | null>(null);
    /** Jobs whose end was told already, or that had ended before this page opened. */
    const told = useRef<Set<string> | null>(null);

    const control = useCallback((id: string, action: 'stop' | 'continue') => {
        controlJob(id, action).catch(error => addToast(describeBackendError(error), 'error'));
    }, [addToast]);
    const stopJob = useCallback((id: string) => control(id, 'stop'), [control]);
    const continueJob = useCallback((id: string) => control(id, 'continue'), [control]);

    const showInWindow = useCallback((id: string | null) => {
        windowJob.current = id;
        setWindowJobId(id);
        // Short work can end before its window knows its id.
        if (id) removeToast(`job:${id}`);
    }, [removeToast]);

    const receive = useCallback((next: Job[]) => {
        setJobs(next);
        const ended = next.filter(job => !isActive(job));
        if (!told.current) {
            told.current = new Set(ended.map(({ id }) => id));
            return;
        }
        for (const job of next) {
            const toastId = `job:${job.id}`;
            if (isActive(job)) {
                // It was continued, so its last result no longer holds.
                if (told.current.delete(job.id)) removeToast(toastId);
                continue;
            }
            if (told.current.has(job.id)) continue;
            told.current.add(job.id);
            if (job.id === windowJob.current) continue;
            showToast({ id: toastId, ...resultOf(job, { continueJob: () => continueJob(job.id), showWhich: () => setInspectedId(job.id) }) });
        }
    }, [continueJob, removeToast, showToast]);

    useEffect(() => {
        const load = () => { fetchJobs().then(list => receive(list ?? [])).catch(() => { /* Guests have no jobs. */ }); };
        load();
        const stopListening = onHostEvent<Job[]>(JOBS_CHANGED_EVENT, list => receive(list ?? []));
        const stopCatchingUp = onHostEvent(EVENTS_MISSED, load);
        window.addEventListener('auth:login', load);
        return () => {
            stopListening();
            stopCatchingUp();
            window.removeEventListener('auth:login', load);
        };
    }, [receive]);

    const value = useMemo(() => ({
        jobs, activeJobs: jobs.filter(isActive), stopJob, continueJob, showInWindow, windowJobId,
        inspectedJob: jobs.find(({ id }) => id === inspectedId) ?? null, inspectJob: setInspectedId,
    }), [jobs, stopJob, continueJob, showInWindow, windowJobId, inspectedId]);
    return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
};

export const useJobs = () => {
    const context = useContext(JobsContext);
    if (!context) throw new Error('useJobs must be used within JobsProvider');
    return context;
};
