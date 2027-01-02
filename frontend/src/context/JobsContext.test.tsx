import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { ToastContainer } from '../features/layout/ToastContainer';
import { JobsCard } from '../features/jobs/JobsCard';
import { JobResultDialog } from '../features/jobs/JobResultDialog';
import { Job } from '../services/jobs';
import { JobsProvider } from './JobsContext';
import { ToastProvider } from './ToastContext';

const PRIVACY = { hidePackageNames: false, hideCreatorNames: false };
const job = (overrides: Partial<Job> = {}): Job => ({
    id: '1', kind: 'delete', subject: '', state: 'running', isStopped: false, total: 10, finished: 4, failures: [], current: 'A.B.1.var', bytes: 100, bytesDone: 40, startedAt: 0, ...overrides,
});

let known: Job[] = [];
let tell: (jobs: Job[]) => void;
let tellMissed: () => void;
const app = { GetJobs: vi.fn(async () => known), StopJob: vi.fn(async () => undefined), ContinueJob: vi.fn(async () => undefined) };

const show = async () => {
    render(<ToastProvider><JobsProvider><ToastContainer><JobsCard privacy={PRIVACY} /></ToastContainer><JobResultDialog privacy={PRIVACY} /></JobsProvider></ToastProvider>);
    await act(async () => undefined);
};
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('running jobs', () => {
    beforeEach(() => {
        known = [];
        vi.clearAllMocks();
        localStorage.clear();
        vi.stubGlobal('go', { main: { App: app } });
        vi.stubGlobal('runtime', { EventsOn: (name: string, listener: (jobs: Job[]) => void) => { if (name === 'jobs:changed') tell = listener; else tellMissed = () => listener([]); return () => undefined; } });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('shows a job that was running before the page opened, and stops it', async () => {
        known = [job()];
        await show();
        expect(screen.getByText('Deleting 10 files')).toBeInTheDocument();
        expect(screen.getByText('4 of 10 files')).toBeInTheDocument();
        press('Stop');
        expect(app.StopJob).toHaveBeenCalledExactlyOnceWith('1');
    });

    it('can be made small and found again', async () => {
        known = [job()];
        await show();
        press('Make small. The work goes on');
        expect(screen.queryByText('Deleting 10 files')).toBeNull();
        press('Show running work, 40%');
        expect(screen.getByText('Deleting 10 files')).toBeInTheDocument();
    });

    it('learns about an end that it missed', async () => {
        known = [job()];
        await show();
        known = [job({ state: 'ended', finished: 10 })];
        await act(async () => tellMissed());
        expect(screen.getByText('10 files deleted')).toBeInTheDocument();
    });

    it('tells the result once, and says nothing about jobs that ended long ago', async () => {
        known = [job({ id: 'old', state: 'ended', finished: 10 })];
        await show();
        expect(screen.queryByText('10 files deleted')).toBeNull();
        const ended = [...known, job({ state: 'ended', finished: 10 })];
        act(() => tell([...known, job()]));
        act(() => tell(ended));
        act(() => tell(ended));
        expect(screen.getAllByText('10 files deleted')).toHaveLength(1);
    });

    it('lists what was left out and tries again', async () => {
        await show();
        act(() => tell([job({ state: 'ended', finished: 9, failures: [{ name: 'A.B.1.var', key: 'C:/A.B.1.var', trouble: 'busy' }] })]));
        press('See which');
        expect(screen.getByText('A.B.1.var')).toBeInTheDocument();
        expect(screen.getByText('In use by another program')).toBeInTheDocument();
        fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Try again' }));
        expect(app.ContinueJob).toHaveBeenCalledExactlyOnceWith('1');
    });
});
