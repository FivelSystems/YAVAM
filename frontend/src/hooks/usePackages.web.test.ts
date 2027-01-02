import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePackages } from './usePackages';
import { fetchWithAuth } from '../services/api';
import { waitForEventStream } from '../services/wails-polyfill';

vi.mock('../services/api', () => ({ fetchWithAuth: vi.fn(async () => ({ ok: true })) }));
vi.mock('../services/wails-polyfill', () => ({ waitForEventStream: vi.fn() }));

const LIBRARY = 'C:/lib';
const OTHER_LIBRARY = 'C:/other';

const scannedUrls = () =>
    vi.mocked(fetchWithAuth).mock.calls.map(([url]) => String(url)).filter(url => url.startsWith('/api/packages'));

describe('web client scans', () => {
    let openStream: () => void;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(fetchWithAuth).mockImplementation(async () => ({ ok: true }) as Response);
        delete (window as unknown as { go?: unknown }).go;
        const isOpen = new Promise<void>(resolve => { openStream = resolve; });
        vi.mocked(waitForEventStream).mockReturnValue(isOpen);
    });

    it('requests the scan only once the event stream is open', async () => {
        const { result } = renderHook(() => usePackages(LIBRARY));
        await act(async () => { void result.current.scanPackages(); });
        expect(scannedUrls()).toHaveLength(0);

        await act(async () => { openStream(); });
        expect(scannedUrls()).toHaveLength(1);
    });

    it('scans only the latest library when switched while waiting', async () => {
        const { result, rerender } = renderHook(({ library }) => usePackages(library), {
            initialProps: { library: LIBRARY },
        });
        await act(async () => { void result.current.scanPackages(); });
        rerender({ library: OTHER_LIBRARY });
        await act(async () => { void result.current.scanPackages(); });
        await act(async () => { openStream(); });

        expect(scannedUrls()).toHaveLength(1);
        expect(scannedUrls()[0]).toContain(encodeURIComponent(OTHER_LIBRARY));
    });

    describe('when the scan ends without an event', () => {
        const known = [{ filePath: `${LIBRARY}/A.B.1.var`, fileName: 'A.B.1.var', size: 1, meta: {}, isCorrupt: false }];
        const answerScanWith = (scan: unknown) => vi.mocked(fetchWithAuth).mockImplementation(async url =>
            (String(url).startsWith('/api/packages') ? scan : { ok: true, json: async () => known }) as Response);
        const scanUntilAnswered = async () => {
            vi.mocked(waitForEventStream).mockResolvedValue();
            const hook = renderHook(() => usePackages(LIBRARY));
            await act(async () => { void hook.result.current.scanPackages('requested'); await vi.advanceTimersByTimeAsync(0); });
            return hook.result;
        };

        beforeEach(() => { vi.useFakeTimers(); });
        afterEach(() => { vi.useRealTimers(); });

        it('takes the list from the server once nothing more arrives', async () => {
            answerScanWith({ ok: true, text: async () => '[{}]' });
            const result = await scanUntilAnswered();
            expect(result.current.loading).toBe(true);

            await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
            expect(result.current.loading).toBe(false);
            expect(result.current.packages).toHaveLength(1);
            expect(result.current.scanReport).toMatchObject({ state: 'done', total: 1 });
            expect(result.current.scanStages.analyzing.done).toBe(true);
        });

        it('says that it was stopped when another scan took its place', async () => {
            answerScanWith({ ok: true, text: async () => '' });
            const result = await scanUntilAnswered();
            await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
            expect(result.current.loading).toBe(false);
            expect(result.current.scanReport?.state).toBe('stopped');
        });

        it('says why the server refused it', async () => {
            answerScanWith({ ok: false, status: 403, json: async () => ({ message: 'This library does not allow that' }) });
            const result = await scanUntilAnswered();
            expect(result.current.loading).toBe(false);
            expect(result.current.scanReport).toMatchObject({ state: 'failed', error: 'This library does not allow that' });
        });
    });
});
