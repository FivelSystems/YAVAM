import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../context/ToastContext';
import { ScanReport, ScanStages } from '../../types';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';
import { ToastContainer } from './ToastContainer';
import { useScanNotices } from './useScanNotices';

const scanPackages = vi.fn();
const cancelScan = vi.fn();
const setSearchQuery = vi.fn();
const setScreen = vi.fn();
const stages: ScanStages = { discovery: { current: 9, total: 9, done: true }, scanning: { current: 3, total: 6, done: false }, analyzing: { current: 0, total: 0, done: false } };
let scan: { packages: unknown[]; scanReport: ScanReport | null; scanSlots: { phase: string } };

vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => ({ ...scan, scanStages: stages, scanPackages, cancelScan }) }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ nameOf: (path: string) => path.split('/').pop() }) }));
vi.mock('../../context/FilterContext', () => ({ useFilterContext: () => ({ setSearchQuery }) }));
vi.mock('../../context/ScreenContext', () => ({ useScreenContext: () => ({ screen: 'library', setScreen }) }));

const Notices = () => { useScanNotices(); return <ToastContainer />; };
const page = () => <ToastProvider><Notices /></ToastProvider>;

const report = (overrides: Partial<ScanReport> = {}): ScanReport =>
    ({ id: 1, library: 'C:/VaM/Main', reason: 'requested', state: 'running', isFirst: false, total: 6, added: 0, removed: 0, corrupt: 0, ...overrides });

/** Shows a running scan for a while, then its result. */
const runScan = (running: Partial<ScanReport>, result: Partial<ScanReport>, duration = 3000) => {
    scan.scanReport = report(running);
    const view = render(page());
    act(() => { vi.advanceTimersByTime(duration); });
    scan.scanReport = report({ ...running, state: 'done', ...result });
    view.rerender(page());
    act(() => { vi.advanceTimersByTime(300); });
    return view;
};

describe('scan notices', () => {
    beforeEach(() => {
        stubMemoryLocalStorage();
        // Animations keep the real clock.
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        vi.clearAllMocks();
        scan = { packages: [{}], scanReport: null, scanSlots: { phase: 'placed' } };
    });
    afterEach(() => vi.useRealTimers());

    it('shows a requested scan at once, with its step and a way to stop it', () => {
        scan.scanReport = report();
        render(page());
        expect(screen.getByText('Scanning Main')).toBeInTheDocument();
        expect(screen.getByText('3 of 6 packages')).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Show details'));
        fireEvent.click(screen.getByText('Stop'));
        expect(cancelScan).toHaveBeenCalledOnce();
    });

    it('announces a scan nobody asked for only when it takes a while', () => {
        scan.scanReport = report({ reason: 'opened' });
        render(page());
        act(() => { vi.advanceTimersByTime(1900); });
        expect(screen.queryByText('Scanning Main')).toBeNull();
        act(() => { vi.advanceTimersByTime(200); });
        expect(screen.getByText('Scanning Main')).toBeInTheDocument();
    });

    it('leaves the first scan to the page that already shows it', () => {
        scan.scanReport = report({ reason: 'opened' });
        scan.scanSlots = { phase: 'held' };
        render(page());
        act(() => { vi.advanceTimersByTime(5000); });
        expect(screen.queryByText('Scanning Main')).toBeNull();
    });

    it('turns into what the scan found, and offers the corrupt ones', () => {
        runScan({}, { added: 2, removed: 1, corrupt: 1 });
        expect(screen.queryByText('Scanning Main')).toBeNull();
        expect(screen.getByText('2 new, 1 gone, 1 corrupt')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Show corrupt'));
        expect(setSearchQuery).toHaveBeenCalledWith('status:corrupt');
    });

    it('answers a requested scan even when nothing changed', () => {
        runScan({}, {});
        expect(screen.getByText('6 packages, nothing new')).toBeInTheDocument();
    });

    it('removes the result from the page once it has been read', async () => {
        runScan({}, {});
        act(() => { vi.advanceTimersByTime(9000); });
        vi.useRealTimers();
        await waitFor(() => expect(document.querySelectorAll('[aria-live] p')).toHaveLength(0));
    });

    it.each([['opened', {}], ['followup', { added: 2, removed: 3 }]] as const)('ends an uneventful "%s" scan without a word', async (reason, result) => {
        runScan({ reason }, result);
        vi.useRealTimers();
        await waitFor(() => expect(document.querySelectorAll('[aria-live] p')).toHaveLength(0));
    });

    it('keeps a failure on screen and can try again', () => {
        runScan({}, { state: 'failed', error: 'open C:/VaM/Main: Access is denied.' });
        act(() => { vi.advanceTimersByTime(60_000); });
        expect(screen.getByText('Main: no access')).toBeInTheDocument();
        fireEvent.click(screen.getByText('Try again'));
        expect(scanPackages).toHaveBeenCalledWith('requested');
    });

    it('says that a stopped scan kept what it found', () => {
        runScan({}, { state: 'stopped' });
        expect(screen.getByText('Scan stopped')).toBeInTheDocument();
    });
});
