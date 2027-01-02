import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LibraryProvider } from '../../context/LibraryContext';
import { ToastProvider } from '../../context/ToastContext';
import { Library } from '../../types';
import { LibraryWindowProvider, useLibraryWindow } from './LibraryWindowContext';
import { LibraryWindows } from './LibraryWindows';

const library = (path: string, overrides: Partial<Library> = {}): Library => ({
    path, label: '', includeSubfolders: true, isVisible: true, isLocked: false, hasPassword: false, canEdit: true, canDownload: true, canDownloadMany: true,
    hasBundleLimit: false, bundleLimit: 50, bundleCountsDependencies: false, lastScannedAt: 0, ...overrides,
});

const scanLibrary = vi.fn();
vi.mock('../../context/PackageContext', () => ({
    usePackageContext: () => ({ loading: false, scanReport: null, scanError: null, scanQueue: [], scanFailures: {}, scanLibrary, stopScanOf: vi.fn() }),
}));
vi.mock('../../context/ServerContext', () => ({ useServerContext: () => ({ isRunning: true }) }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));

let libraries: Library[];
const app = {
    GetConfig: vi.fn(async () => ({ setupDone: true })),
    GetLibraries: vi.fn(async () => libraries),
    GetLibrarySummaries: vi.fn(async () => ({ 'C:\\Main': { count: 1200, bytes: 2048, corrupt: 2 }, 'D:\\Extra': { count: 1, bytes: 10, corrupt: 0 } })),
    UpdateLibrary: vi.fn(async () => undefined),
    RemoveConfiguredLibrary: vi.fn(async () => undefined),
    SetLibraryPassword: vi.fn(async () => undefined),
};

const Opener = () => { const { open } = useLibraryWindow(); return <button onClick={() => open('libraries')}>open</button>; };
const show = async () => {
    render(<ToastProvider><LibraryProvider><LibraryWindowProvider><Opener /><LibraryWindows privacy={{ censorThumbnails: false, blurAmount: 0, hidePackageNames: false, hideCreatorNames: false }} /></LibraryWindowProvider></LibraryProvider></ToastProvider>);
    await act(async () => undefined);
    await act(async () => { fireEvent.click(screen.getByText('open')); });
};
const press = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

describe('the libraries window', () => {
    beforeEach(() => {
        libraries = [library('C:\\Main'), library('D:\\Extra', { label: 'More' })];
        vi.clearAllMocks();
        localStorage.clear();
        vi.stubGlobal('go', { main: { App: app } });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('lists the libraries with their size and sets up the open one', async () => {
        await show();
        expect(screen.getByText('1,200 packages')).toBeInTheDocument();
        expect(screen.getByText('1,201 packages in 2 libraries')).toBeInTheDocument();
        expect(screen.getByLabelText('Name')).toHaveValue('Main');
        await press('Scan again');
        expect(scanLibrary).toHaveBeenCalledExactlyOnceWith('C:\\Main');
    });

    it('saves a new name when the field is left, never an empty one', async () => {
        await show();
        const name = screen.getByLabelText('Name');
        fireEvent.change(name, { target: { value: '   ' } });
        fireEvent.blur(name);
        expect(app.UpdateLibrary).not.toHaveBeenCalled();
        fireEvent.change(name, { target: { value: 'Everyday' } });
        await act(async () => { fireEvent.blur(name); });
        expect(app.UpdateLibrary).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ path: 'C:\\Main', label: 'Everyday' }));
    });

    it('takes a switch back when it could not be saved', async () => {
        app.UpdateLibrary.mockRejectedValueOnce(new Error('disk full'));
        await show();
        const changes = screen.getByRole('switch', { name: 'Make changes' });
        await act(async () => { fireEvent.click(changes); });
        expect(screen.getByRole('switch', { name: 'Make changes' })).toBeChecked();
    });

    it('removes a library only after asking, and comes back to the list', async () => {
        await show();
        await press('Remove from YAVAM…');
        expect(screen.getByText('No file is deleted.')).toBeInTheDocument();
        expect(app.RemoveConfiguredLibrary).not.toHaveBeenCalled();
        libraries = [libraries[1]];
        await press('Remove from YAVAM');
        expect(app.RemoveConfiguredLibrary).toHaveBeenCalledExactlyOnceWith('C:\\Main');
        expect(screen.getByLabelText('Name')).toHaveValue('More');
    });

    it('sets a password only when it was typed twice the same', async () => {
        libraries = [library('C:\\Main', { isLocked: true })];
        await show();
        await press('Set its own…');
        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'open up' } });
        fireEvent.change(screen.getByLabelText('Repeat the password'), { target: { value: 'open' } });
        expect(screen.getByRole('button', { name: 'Set password' })).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Repeat the password'), { target: { value: 'open up' } });
        await press('Set password');
        expect(app.SetLibraryPassword).toHaveBeenCalledExactlyOnceWith('C:\\Main', 'open up');
    });

    it('keeps a typed password through Escape and a click beside the window', async () => {
        libraries = [library('C:\\Main', { isLocked: true })];
        await show();
        await press('Set its own…');
        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'open up' } });
        await act(async () => {
            fireEvent.keyDown(window, { key: 'Escape' });
            fireEvent.click(screen.getByRole('dialog', { name: 'Password for Main' }).previousElementSibling!);
        });
        expect(screen.getByLabelText('New password')).toHaveValue('open up');
    });

    it('cannot be left while it is still saving', async () => {
        let finish = () => {};
        app.SetLibraryPassword.mockReturnValueOnce(new Promise<undefined>(resolve => { finish = () => resolve(undefined); }));
        libraries = [library('C:\\Main', { isLocked: true })];
        await show();
        await press('Set its own…');
        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'open up' } });
        fireEvent.change(screen.getByLabelText('Repeat the password'), { target: { value: 'open up' } });
        await press('Set password');
        expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
        await act(async () => finish());
        expect(screen.queryByLabelText('New password')).toBeNull();
    });
});
