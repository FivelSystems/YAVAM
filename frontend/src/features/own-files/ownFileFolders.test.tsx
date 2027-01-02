import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { OwnFileFolder } from '../../services/ownFileFolders';
import { OwnFileFolders, OwnFilesSwitch } from './OwnFileFolders';
import { OwnFileRows } from './OwnFileRows';
import { UnreadFilesDialog } from './UnreadFilesDialog';

const GAME = 'D:\\VaM', LIBRARY = 'D:\\VaM\\AddonPackages', BACKUP = 'E:\\Backup';
const app = vi.hoisted(() => ({ GetOwnFileFolders: vi.fn(), ReadOwnFiles: vi.fn(async () => undefined), RetryOwnFiles: vi.fn(), GetOwnFilePicture: vi.fn(async () => '') }));
const windows = vi.hoisted(() => ({ open: vi.fn(), close: vi.fn() }));
const addToast = vi.hoisted(() => vi.fn());
vi.mock('../../services/host', () => ({ hostApp: () => app, isHost: () => true, onHostEvent: () => () => undefined }));
vi.mock('../../context/ToastContext', () => ({ useToasts: () => ({ addToast }) }));
vi.mock('../library-manager/LibraryWindowContext', () => ({ useLibraryWindow: () => windows }));

const folder = (extra: Partial<OwnFileFolder> = {}): OwnFileFolder => ({ path: GAME, isLoose: false, state: 'done', isReachable: true, files: 3, unread: [], unreadCount: 0, libraries: [LIBRARY], ...extra });
const partial = folder({ state: 'partial', unreadCount: 2, unread: [{ name: 'Evening', kind: 'scene', folder: 'Saves/scene', reason: 'denied' }] });
const openPrivacy = { censorThumbnails: false, blurAmount: 10, hidePackageNames: false, hideCreatorNames: false };
const show = (ui: React.ReactElement) => act(async () => { render(ui); });
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

describe('folders with own files', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        app.GetOwnFileFolders.mockResolvedValue([folder(), folder({ path: BACKUP, isLoose: true, files: 1, libraries: [] })]);
    });

    it('can be turned off per library, and only where there is a game', async () => {
        await show(<><OwnFilesSwitch library={LIBRARY} /><OwnFilesSwitch library="F:\Archive" /></>);
        expect(screen.getByText('Read. 3 files of yours use packages.')).toBeInTheDocument();
        const [toggle, ...others] = screen.getAllByRole('switch');
        expect(others).toHaveLength(0);
        await act(async () => { fireEvent.click(toggle); });
        expect(app.ReadOwnFiles).toHaveBeenCalledExactlyOnceWith(GAME, false);
    });

    it('lists those that are only read, and stops reading them', async () => {
        await show(<OwnFileFolders />);
        expect(screen.queryByText('VaM')).toBeNull();
        expect(screen.getByText('Read. 1 file of yours uses packages.')).toBeInTheDocument();
        await press('Stop reading Backup');
        expect(app.ReadOwnFiles).toHaveBeenCalledExactlyOnceWith(BACKUP, false);
        expect(addToast).toHaveBeenCalledWith(expect.stringContaining('No file was deleted'), 'success');
    });

    it('leads to what could not be read', async () => {
        app.GetOwnFileFolders.mockResolvedValue([partial]);
        await show(<OwnFilesSwitch library={LIBRARY} />);
        await press('See which…');
        expect(windows.open).toHaveBeenCalledWith('unread-files');
    });

    it('says what could not be read and why, and closes once it can be', async () => {
        app.GetOwnFileFolders.mockResolvedValue([partial]);
        app.RetryOwnFiles.mockResolvedValueOnce([partial]).mockResolvedValueOnce([folder()]);
        await show(<UnreadFilesDialog privacy={openPrivacy} />);
        expect(screen.getByText('Evening')).toBeInTheDocument();
        expect(screen.getByText('Scene · VaM / Saves / scene · Windows does not allow reading it')).toBeInTheDocument();
        expect(screen.getByText('And 1 more.')).toBeInTheDocument();
        await press('Try again');
        expect(windows.close).not.toHaveBeenCalled();
        await press('Try again');
        expect(windows.close).toHaveBeenCalledOnce();
    });

    it('hides names in privacy mode', async () => {
        app.GetOwnFileFolders.mockResolvedValue([partial]);
        await show(<UnreadFilesDialog privacy={{ ...openPrivacy, hidePackageNames: true }} />);
        expect(screen.queryByText('Evening')).toBeNull();
        expect(screen.queryByText(/Saves/)).toBeNull();
    });

    it('shows the picture beside a file, blurred in privacy mode', async () => {
        app.GetOwnFilePicture.mockResolvedValueOnce('data:image/jpeg;base64,AAAA');
        const file = { name: 'Evening', kind: 'scene' as const, folder: 'Saves/scene', game: 'VaM', isLoose: false, path: `${GAME}\\Saves\\scene\\Evening.json` };
        await show(<OwnFileRows use={{ count: 1, files: [file] }} privacy={{ ...openPrivacy, censorThumbnails: true }} />);
        expect(app.GetOwnFilePicture).toHaveBeenCalledWith(file.path);
        expect(document.querySelector('img')).toHaveStyle({ filter: 'blur(10px)' });
    });
});
