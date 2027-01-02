import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CleanupAnswer, FoundFile, FreeAgain } from '../../services/cleanup';
import { fakeDiscover } from '../../test/fakeDiscover';
import { VarPackage } from '../../types';
import { CleanupScreen } from './CleanupScreen';

const LIBRARY = 'C:\\VaM';
const PRIVACY = { censorThumbnails: false, blurAmount: 0, hidePackageNames: false, hideCreatorNames: false };
const inLibrary = (relative: string) => `${LIBRARY}\\${relative}`;

const makePackage = (relative: string, extra: Partial<VarPackage> = {}): VarPackage => {
    const fileName = relative.split('\\').pop()!;
    const [creator, packageName, version] = fileName.split('.');
    return { filePath: inLibrary(relative), fileName, size: 100, isEnabled: true, meta: { creator, packageName, version }, ...extra } as VarPackage;
};
const found = (relative: string, kind: FoundFile['kind'], extra: Partial<FoundFile> = {}): FoundFile =>
    ({ filePath: inLibrary(relative), kind, set: '', folder: '', isSuggested: true, reason: '', newerVersion: '', user: null, ...extra });

const packages = { current: [] as VarPackage[], isScanDone: true };
const access = { isGuest: false };
const discover = { ...fakeDiscover, isOnline: false };
const scanPackages = vi.fn();
const actOn = vi.fn();
const setContextMenu = vi.fn();
const openWindow = vi.fn();
const findCleanup = vi.fn(async (_query: unknown): Promise<CleanupAnswer> => ({ isScanned: true, findings: [] }));
const findFreeAgain = vi.fn(async (_library: string): Promise<FreeAgain> => ({ files: [], otherCount: 0, replaceable: [] }));

vi.mock('../auth/AuthContext', () => ({ useAuth: () => access }));
vi.mock('../discover/DiscoverContext', () => ({ useDiscover: () => discover }));
vi.mock('../pocket/PocketContext', () => ({ usePocket: () => ({ actOn }) }));
vi.mock('../library-manager/LibraryWindowContext', () => ({ useLibraryWindow: () => ({ open: openWindow }) }));
vi.mock('../../context/SelectionContext', () => ({ useSelectionContext: () => ({ setContextMenu }) }));
vi.mock('../../hooks/useThumbnail', () => ({ useThumbnail: () => undefined }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ activeLibraryPath: 'C:\\VaM', librarySettings: [], nameOf: () => 'VaM' }) }));
vi.mock('../../context/PackageContext', () => ({
    usePackageContext: () => ({ libraryPackages: packages.current, loading: false, loadedLibraryPath: 'C:\\VaM', scanStages: { analyzing: { done: packages.isScanDone } }, scanPackages }),
}));

const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));
const showKind = async (name: RegExp) => fireEvent.click(await screen.findByRole('radio', { name }));
const REVIEW = /^Review/;
const renderScreen = (shown: VarPackage[], findings: FoundFile[] = [], privacy = PRIVACY, areOwnFilesUnread = false) => {
    packages.current = shown;
    findCleanup.mockResolvedValue({ isScanned: true, findings, areOwnFilesUnread });
    return render(<CleanupScreen privacy={privacy} />);
};
const broken = () => renderScreen([makePackage('A.B.1.var', { isCorrupt: true })], [found('A.B.1.var', 'corrupt')]);

describe('CleanupScreen', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
        packages.isScanDone = true;
        access.isGuest = false;
        discover.isOnline = false;
        (window as any).go = { main: { App: { FindCleanup: findCleanup, FindFreeAgain: findFreeAgain, TryHubAgain: vi.fn(async () => undefined) } } };
    });
    afterEach(() => {
        cleanup();
        delete (window as any).go;
    });

    it('hands over only what is marked in the open section, and keeps the marks of the others', async () => {
        renderScreen(
            [makePackage('A.B.1.var'), makePackage('looks\\A.B.1.var'), makePackage('C.D.1.var', { isCorrupt: true })],
            [found('A.B.1.var', 'duplicate', { set: 's' }), found('looks\\A.B.1.var', 'duplicate', { set: 's', folder: 'looks', isSuggested: false }), found('C.D.1.var', 'corrupt')],
        );
        await press('Review 1 file…');
        expect(actOn).toHaveBeenLastCalledWith('delete', [inLibrary('A.B.1.var')], { cleanup: { [inLibrary('A.B.1.var')]: 'duplicate' } });

        fireEvent.click(screen.getByRole('checkbox', { name: /in looks/ }));
        expect(screen.getByText('No copy stays')).toBeTruthy();

        await showKind(/^Corrupt/);
        await press('Review 1 file…');
        expect(actOn).toHaveBeenLastCalledWith('delete', [inLibrary('C.D.1.var')], { cleanup: { [inLibrary('C.D.1.var')]: 'corrupt' } });

        await showKind(/^Duplicates, 2 files, 2 to delete/);
        expect(screen.getByRole('button', { name: 'Review 2 files…' })).toBeTruthy();
    });

    it('opens the menu of a package on right-click, without ticking it', async () => {
        renderScreen(
            [makePackage('A.B.1.var'), makePackage('looks\\A.B.1.var'), makePackage('C.D.1.var', { isCorrupt: true })],
            [found('A.B.1.var', 'duplicate', { set: 's' }), found('looks\\A.B.1.var', 'duplicate', { set: 's', folder: 'looks', isSuggested: false }), found('C.D.1.var', 'corrupt')],
        );
        const copy = await screen.findByRole('checkbox', { name: /in looks/ });
        fireEvent.contextMenu(copy, { clientX: 30, clientY: 40 });
        expect(setContextMenu).toHaveBeenCalledExactlyOnceWith({ open: true, x: 30, y: 40, pkg: packages.current[1], mode: 'anchored' });
        expect(copy.getAttribute('aria-checked')).toBe('false');

        await showKind(/^Corrupt/);
        fireEvent.contextMenu(screen.getByRole('checkbox', { name: /Delete D/ }));
        expect(setContextMenu).toHaveBeenLastCalledWith(expect.objectContaining({ pkg: packages.current[2] }));
    });

    it('keeps old versions that own files use, and says what is not read', async () => {
        renderScreen([makePackage('A.B.1.var'), makePackage('A.B.2.var')], [found('A.B.1.var', 'obsolete', { isSuggested: false, reason: 'own-files', newerVersion: '2' })], PRIVACY, true);
        await showKind(/^Old versions/);
        expect(screen.getByText('Used by your own files')).toBeTruthy();
        expect(await screen.findByText(/could not read all of your own files/)).toBeTruthy();
    });

    it('puts a free package that only own files use under Needed', async () => {
        discover.isOnline = true;
        findFreeAgain.mockResolvedValue({ files: [{ filePath: inLibrary('A.B.1.var'), userCount: 0, isUsedByOwnFiles: true }], otherCount: 0, replaceable: [] });
        renderScreen([makePackage('A.B.1.var')]);
        await showKind(/^Available online/);
        expect(await screen.findByText(/Needed by your files/i)).toBeTruthy();
    });

    it('asks for one particular folder', async () => {
        renderScreen([makePackage('A.B.1.var'), makePackage('looks\\A.B.1.var')], [found('A.B.1.var', 'duplicate', { set: 's' }), found('looks\\A.B.1.var', 'duplicate', { set: 's', folder: 'looks' })]);
        await showKind(/^looks/);
        await waitFor(() => expect(findCleanup).toHaveBeenLastCalledWith({ library: LIBRARY, keep: 'folder', folder: 'looks' }));
    });

    it('asks the backend again with another rule', async () => {
        renderScreen([makePackage('A.B.1.var'), makePackage('looks\\A.B.1.var')], [found('A.B.1.var', 'duplicate', { set: 's' }), found('looks\\A.B.1.var', 'duplicate', { set: 's', folder: 'looks' })]);
        fireEvent.click(await screen.findByText('Newest'));
        await waitFor(() => expect(findCleanup).toHaveBeenLastCalledWith({ library: LIBRARY, keep: 'newest', folder: null }));
    });

    it('does not contact the VaM Hub while that is off', async () => {
        renderScreen([makePackage('A.B.1.var')]);
        await showKind(/Available online, Needs a connection/);
        await press('Go online');
        expect(discover.switchOnline).toHaveBeenCalledWith(true);
        expect(findFreeAgain).not.toHaveBeenCalled();
    });

    it('lists what is available online by itself, with nothing ticked', async () => {
        discover.isOnline = true;
        findFreeAgain.mockResolvedValue({ files: [{ filePath: inLibrary('A.B.1.var'), userCount: 0 }, { filePath: inLibrary('C.D.1.var'), userCount: 0 }], otherCount: 3, takenDown: [inLibrary('E.F.1.var')], replaceable: [] });
        renderScreen([makePackage('A.B.1.var'), makePackage('C.D.1.var', { isEnabled: false })]);
        await showKind(/Available online/);
        expect((await screen.findAllByRole('checkbox')).map(box => box.getAttribute('aria-checked'))).toEqual(['false', 'false']);
        expect(screen.getByText(/3 more packages are on the VaM Hub too, but not as the same free file/)).toBeTruthy();
        expect((screen.getByRole('button', { name: REVIEW }) as HTMLButtonElement).disabled).toBe(true);

        await press('Mark disabled');
        await press(REVIEW);
        expect(actOn).toHaveBeenCalledExactlyOnceWith('delete', [inLibrary('C.D.1.var')], { cleanup: { [inLibrary('C.D.1.var')]: 'online' } });
    });

    it('keeps packages that others need apart, and says so when they go', async () => {
        discover.isOnline = true;
        findFreeAgain.mockResolvedValue({ files: [{ filePath: inLibrary('A.B.1.var'), userCount: 12 }, { filePath: inLibrary('C.D.1.var'), userCount: 0 }], otherCount: 0, replaceable: [] });
        renderScreen([makePackage('A.B.1.var'), makePackage('C.D.1.var')]);
        await showKind(/Available online, 2 files/);
        fireEvent.click(await screen.findByRole('checkbox', { name: /Delete D/ }));
        expect(screen.queryByRole('checkbox', { name: /Delete B/ })).toBeNull();

        await press(/^Needed \(1\)/);
        const needed = screen.getByRole('checkbox', { name: /Delete B.*Needed by 12/ });
        expect(needed.getAttribute('aria-checked')).toBe('false');
        expect(screen.getByText(/will not work properly until you download them again/)).toBeTruthy();
        fireEvent.click(needed);
        await press('Review 2 files…');
        expect(actOn).toHaveBeenCalledExactlyOnceWith('delete', [inLibrary('A.B.1.var'), inLibrary('C.D.1.var')], { cleanup: { [inLibrary('A.B.1.var')]: 'online-needed', [inLibrary('C.D.1.var')]: 'online' } });
    });

    it('lists nothing when the VaM Hub does not answer', async () => {
        discover.isOnline = true;
        findFreeAgain.mockRejectedValueOnce('the VaM Hub is not answering');
        renderScreen([makePackage('A.B.1.var')]);
        await showKind(/Available online/);
        expect(await screen.findByText('The VaM Hub isn’t answering')).toBeTruthy();
        expect(screen.queryByRole('checkbox')).toBeNull();
        await press('Try again');
        await waitFor(() => expect(findFreeAgain).toHaveBeenCalledTimes(2));
    });

    it('asks the VaM Hub once for the same packages, also after leaving and coming back', async () => {
        discover.isOnline = true;
        findFreeAgain.mockResolvedValue({ files: [], otherCount: 0, replaceable: [] });
        renderScreen([makePackage('A.B.1.var')]).unmount();
        render(<CleanupScreen privacy={PRIVACY} />);
        expect(await screen.findByRole('radio', { name: /Available online, 0 files/ })).toBeTruthy();
        expect(findFreeAgain).toHaveBeenCalledTimes(1);
        cleanup();

        renderScreen([makePackage('A.B.1.var')]);
        await waitFor(() => expect(findFreeAgain).toHaveBeenCalledTimes(2));
    });

    it('replaces corrupt files that the VaM Hub has', async () => {
        discover.isOnline = true;
        findFreeAgain.mockResolvedValue({ files: [], otherCount: 0, replaceable: [{ filePath: inLibrary('A.B.1.var'), id: 'A.B.1' }] });
        broken();
        await press('Replace 1 from the VaM Hub…');
        expect(actOn).toHaveBeenCalledExactlyOnceWith('install', ['hub:A.B.1'], { includesDependencies: false });
    });

    it('suggests nothing until a scan has finished', async () => {
        packages.isScanDone = false;
        broken();
        expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
        fireEvent.click(screen.getAllByText('Scan again').pop()!);
        expect(scanPackages).toHaveBeenCalledOnce();
        cleanup();

        packages.isScanDone = true;
        findCleanup.mockResolvedValue({ isScanned: false, findings: [] });
        render(<CleanupScreen privacy={PRIVACY} />);
        expect(await screen.findByText('The last scan did not finish')).toBeTruthy();
    });

    it('offers nothing to guests', () => {
        access.isGuest = true;
        broken();
        expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
        expect(findCleanup).not.toHaveBeenCalled();
    });

    it('remembers what should never be suggested, and can forget it', async () => {
        broken();
        await press('Never suggest B');
        expect(screen.getByText('All tidy')).toBeTruthy();
        cleanup();

        broken();
        expect(await screen.findByText('All tidy')).toBeTruthy();
        await press(/Suggest again/);
        expect(await screen.findByRole('checkbox', { name: /Delete B/ })).toBeTruthy();
    });

    it('hides names in privacy mode', async () => {
        renderScreen([makePackage('Someone.Secret.1.var')], [found('Someone.Secret.1.var', 'obsolete', { reason: 'used', user: { filePath: '', creator: 'X', packageName: 'Secret', version: '1' } })], { ...PRIVACY, censorThumbnails: true, hidePackageNames: true, hideCreatorNames: true });
        await screen.findByRole('checkbox');
        expect(document.body.innerHTML).not.toMatch(/Secret|Someone/);
    });
});
