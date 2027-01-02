import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../context/ToastContext';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';
import { ToastContainer } from './ToastContainer';
import { useRemoteScanNotices } from './useRemoteScanNotices';

const listeners = new Map<string, (data: unknown) => void>();
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ nameOf: (path: string) => path.split('/').pop() }) }));
vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => ({}) }));

const Notices = () => { useRemoteScanNotices(); return <ToastContainer />; };
const news = (payload: object, afterMs = 0) => act(() => {
    vi.setSystemTime(Date.now() + afterMs);
    listeners.get('library:reading')!({ libraryPath: 'C:/VaM/Main', payload: { percent: 0, isOver: false, hasFailed: false, ...payload } });
});

describe('scans of another device', () => {
    beforeEach(() => {
        stubMemoryLocalStorage();
        vi.useFakeTimers({ toFake: ['Date'] });
        (window as any).runtime = { EventsOn: (name: string, listener: (data: unknown) => void) => { listeners.set(name, listener); return () => listeners.delete(name); } };
        render(<ToastProvider><Notices /></ToastProvider>);
    });
    afterEach(() => { vi.useRealTimers(); delete (window as any).runtime; });

    it('are shown with their progress, and then as done', () => {
        news({ stage: 'discovery' });
        news({ stage: 'scanning', percent: 50 }, 2500);
        expect(screen.getByText('Scanning Main')).toBeInTheDocument();
        expect(screen.getByText(/Read packages, started on another device/)).toBeInTheDocument();
        expect(screen.getByText('49')).toBeInTheDocument();
        news({ isOver: true });
        expect(screen.getByText('Main is up to date')).toBeInTheDocument();
    });

    it('are not mentioned when they take a moment', () => {
        news({ stage: 'scanning', percent: 50 });
        news({ isOver: true }, 500);
        expect(screen.queryByText(/Main/)).toBeNull();
    });

    it('come back after lost events only if they still run', async () => {
        news({ stage: 'discovery' });
        news({ stage: 'scanning', percent: 10 }, 2500);
        act(() => listeners.get('events:missed')!(null));
        await vi.waitFor(() => expect(screen.queryByText('Scanning Main')).toBeNull());
        news({ stage: 'scanning', percent: 20 });
        expect(screen.getByText('Scanning Main')).toBeInTheDocument();
    });
});
