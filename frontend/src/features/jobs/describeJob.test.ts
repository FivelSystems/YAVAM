import { describe, expect, it, vi } from 'vitest';
import { Job, Trouble } from '../../services/jobs';
import { percentDone, resultOf, timeLeft, titleOf } from './describeJob';

const job = (overrides: Partial<Job> = {}): Job => ({
    id: '1', kind: 'delete', subject: '', state: 'ended', isStopped: false, total: 10, finished: 10, failures: [], current: '', bytes: 1000, bytesDone: 1000, startedAt: 0, ...overrides,
});
const failures = (...troubles: Trouble[]) => troubles.map((trouble, index) => ({ name: `a${index}.var`, key: `C:/a${index}.var`, trouble }));
const choices = { continueJob: vi.fn(), showWhich: vi.fn() };
const labels = (ended: Job) => resultOf(ended, choices).actions?.map(({ label }) => label) ?? [];

describe('a job in words', () => {
    it('names what it does', () => {
        expect(titleOf(job({ kind: 'install', total: 1 }))).toBe('Installing 1 file');
        expect(titleOf(job({ kind: 'duplicate', subject: 'Main' }))).toBe('Duplicating Main');
        expect(titleOf(job({ kind: 'zip', total: 3 }))).toBe('Saving 3 packages as ZIP');
    });

    it('measures by size, and guesses the time only once there is something to judge by', () => {
        expect(percentDone(job({ bytesDone: 250 }))).toBe(25);
        expect(percentDone(job({ bytes: 0, bytesDone: 0, finished: 5 }))).toBe(50);
        const running = job({ state: 'running', bytesDone: 500, startedAt: 1 });
        expect(timeLeft(running, 1000)).toBe('');
        expect(timeLeft(running, 10_001)).toBe('Less than a minute left');
        expect(timeLeft(running, 180_001)).toBe('About 3 min left');
    });

    it('says what was done, and offers the rest of a stopped job', () => {
        expect(resultOf(job(), choices).message).toBe('10 files deleted');
        const stopped = job({ isStopped: true, finished: 4 });
        expect(resultOf(stopped, choices).note).toBe('4 of 10 files were deleted.');
        expect(labels(stopped)).toEqual(['Continue']);
    });

    it('gives the reason when all files share one, and lists them either way', () => {
        const ended = job({ finished: 8, failures: failures('busy', 'busy') });
        expect(resultOf(ended, choices)).toMatchObject({ type: 'error', message: '2 of 10 files were not deleted', note: expect.stringContaining('Close Virt-A-Mate') });
        expect(labels(ended)).toEqual(['Try again', 'See which']);
        expect(resultOf(job({ finished: 8, failures: failures('busy', 'gone') }), choices).note).toBe('Not all for the same reason.');
    });

    it('explains a full drive, and that half a ZIP file is none', () => {
        expect(resultOf(job({ kind: 'install', finished: 4, bytesDone: 400, failures: failures('full') }), choices)).toMatchObject({ message: 'No space left', note: '4 of 10 files were installed. The rest needs 600 B.' });
        const zip = job({ kind: 'zip', finished: 4, failures: failures('full') });
        expect(resultOf(zip, choices).note).toBe('No file was saved.');
        expect(labels(zip)).toEqual(['Try again']);
    });
});
