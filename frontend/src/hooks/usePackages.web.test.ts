import { describe, it, expect, vi, beforeEach } from 'vitest';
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
});
