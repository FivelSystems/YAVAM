import { hostApp, isHost, request } from './host';

export type JobKind = 'enable' | 'disable' | 'delete' | 'install' | 'zip' | 'duplicate' | 'switch';
export type JobState = 'waiting' | 'running' | 'stopping' | 'ended';
/** Why a file was left out. `full` and `offline` end the whole job, because every later file would fail too. */
export type Trouble = 'busy' | 'gone' | 'full' | 'offline' | 'taken' | 'no-bin' | 'denied' | 'changed' | 'differs' | 'damaged' | 'unobtainable' | 'unlisted';

export interface JobFailure {
    name: string;
    /** The package file. */
    key: string;
    trouble: Trouble;
}

export interface Job {
    id: string;
    kind: JobKind;
    /** What the whole job is about, such as a library; empty for picked packages. */
    subject: string;
    state: JobState;
    isStopped: boolean;
    total: number;
    finished: number;
    failures: JobFailure[];
    current: string;
    bytes: number;
    bytesDone: number;
    /** Unix milliseconds; 0 before it starts. */
    startedAt: number;
    /** Files an unfinished online job still has to get. */
    downloads?: string[];
}

type JobAction = 'stop' | 'continue' | 'dismiss';

export const JOBS_CHANGED_EVENT = 'jobs:changed';

export const fetchJobs = async (): Promise<Job[]> => (isHost() ? hostApp().GetJobs() : request<Job[]>('/api/jobs'));

/** What closing YAVAM would cut off, including the work of other devices. */
export const fetchUnfinishedJobs = async (): Promise<Job[]> => (await hostApp().GetUnfinishedJobs?.()) ?? [];

export async function controlJob(id: string, action: JobAction): Promise<void> {
    if (!isHost()) {
        await request('/api/jobs', { id, action });
        return;
    }
    const methods = { stop: 'StopJob', continue: 'ContinueJob', dismiss: 'DismissJob' } as const;
    await hostApp()[methods[action]](id);
}
