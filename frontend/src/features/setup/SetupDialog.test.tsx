import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FolderCheck } from '../library-manager/dialogs/useFolderChoice';
import { SetupDialog } from './SetupDialog';

const app = vi.hoisted(() => ({
    SelectDirectory: vi.fn(), SetPassword: vi.fn(), SetServerEnabled: vi.fn(), StartServer: vi.fn(), FinishSetup: vi.fn(),
    ReadOwnFiles: vi.fn(async () => undefined), CheckLibraryFolder: vi.fn(async (_folder: string): Promise<FolderCheck | null> => null), GetAppVersion: vi.fn(async () => '1.4.0'), SetLastSeenVersion: vi.fn(),
}));
const library = vi.hoisted(() => ({ libraries: [] as string[], addLibrary: vi.fn(async () => true), setNeedsSetup: vi.fn() }));
vi.mock('../../services/host', () => ({ hostApp: () => app, isHost: () => true }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => library }));
vi.mock('../appearance/components/ThemePicker', () => ({ ThemePicker: () => <p>themes</p> }));

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const turnServerOn = () => fireEvent.click(screen.getByRole('switch'));
const typePasswords = (password: string, repeated = password) => {
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: password } });
    fireEvent.change(screen.getByLabelText('Repeat the password'), { target: { value: repeated } });
};

describe('SetupDialog', () => {
    beforeEach(() => {
        for (const mock of [...Object.values(app), library.addLibrary, library.setNeedsSetup]) mock.mockClear();
        app.SetPassword.mockResolvedValue(undefined);
        app.StartServer.mockResolvedValue(undefined);
    });

    it('can be skipped, and then turns nothing on', async () => {
        render(<SetupDialog />);
        press('Skip for now');
        expect(screen.getByText('themes')).toBeInTheDocument();
        press('Next');
        press('Finish');

        await waitFor(() => expect(library.setNeedsSetup).toHaveBeenCalledWith(false));
        expect(app.FinishSetup).toHaveBeenCalledOnce();
        expect(library.addLibrary).not.toHaveBeenCalled();
        expect(app.SetServerEnabled).not.toHaveBeenCalled();
    });

    const pickFolder = async (folder: string, check: Partial<FolderCheck>) => {
        app.CheckLibraryFolder.mockResolvedValueOnce({ kind: 'fine', isRefused: false, message: '', suggestion: '', ...check });
        render(<SetupDialog />);
        fireEvent.change(screen.getByLabelText('Folder'), { target: { value: folder } });
        await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
    };
    const finish = async () => {
        press('Next');
        press('Next');
        press('Finish');
        await waitFor(() => expect(library.setNeedsSetup).toHaveBeenCalledWith(false));
    };

    it('only reads a folder with own files, unless it should be a library', async () => {
        await pickFolder('E:\\Backup', { kind: 'scenes' });
        expect(screen.getByRole('radio', { name: /Only read it/ })).toBeChecked();
        await finish();
        expect(app.ReadOwnFiles).toHaveBeenCalledExactlyOnceWith('E:\\Backup', true);
        expect(library.addLibrary).not.toHaveBeenCalled();
    });

    it('leaves own files next to the library alone if asked to', async () => {
        await pickFolder('D:\\VaM\\AddonPackages', { game: 'D:\\VaM' });
        fireEvent.click(screen.getByRole('switch', { name: 'Protect packages my own files use' }));
        await finish();
        expect(library.addLibrary).toHaveBeenCalledWith('D:\\VaM\\AddonPackages', '');
        expect(app.ReadOwnFiles).toHaveBeenCalledExactlyOnceWith('D:\\VaM', false);
    });

    it('stays open after Escape or a click beside it', () => {
        render(<SetupDialog />);
        fireEvent.keyDown(window, { key: 'Escape' });
        fireEvent.click(screen.getByRole('dialog').previousElementSibling!);
        expect(app.FinishSetup).not.toHaveBeenCalled();
    });

    it('covers the page while the folder window is open', async () => {
        let pick = (_: string) => undefined as void;
        app.SelectDirectory.mockReturnValueOnce(new Promise<string>(resolve => { pick = resolve; }));
        render(<SetupDialog />);
        press('Browse…');
        expect(screen.getByTestId('native-window-shield')).toHaveTextContent('Waiting for the folder window…');
        expect(screen.getByRole('button', { name: 'Browse…' })).toBeDisabled();
        pick('C:/VaM');
        await waitFor(() => expect(screen.getByLabelText('Folder')).toHaveValue('C:/VaM'));
        await waitFor(() => expect(screen.queryByTestId('native-window-shield')).toBeNull());
    });

    it('counts as skipped when it is closed', async () => {
        render(<SetupDialog />);
        press('Close');
        await waitFor(() => expect(library.setNeedsSetup).toHaveBeenCalledWith(false));
        expect(app.FinishSetup).toHaveBeenCalledOnce();
    });

    it('adds the folder that was picked', async () => {
        app.SelectDirectory.mockResolvedValue('D:\\VaM\\AddonPackages');
        render(<SetupDialog />);
        press('Browse…');
        await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
        press('Next');
        press('Next');
        press('Finish');

        await waitFor(() => expect(library.addLibrary).toHaveBeenCalledWith('D:\\VaM\\AddonPackages', ''));
    });

    it('does not go on with the game folder, and offers AddonPackages', async () => {
        const packages = 'D:\\VaM\\AddonPackages';
        app.CheckLibraryFolder.mockImplementation(async folder => folder === packages
            ? { kind: 'fine', isRefused: false, message: '', suggestion: '' }
            : { kind: 'game', isRefused: true, message: 'This is the whole game folder.', suggestion: packages });
        render(<SetupDialog />);
        fireEvent.change(screen.getByLabelText('Folder'), { target: { value: 'D:\\VaM' } });
        expect(await screen.findByRole('alert')).toHaveTextContent('This is the whole game folder.');
        expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

        press('Use AddonPackages');
        expect(screen.getByLabelText('Folder')).toHaveValue(packages);
        expect(screen.queryByRole('alert')).toBeNull();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
    });

    it('does not offer a folder that is a library already', async () => {
        library.libraries = ['D:\\VaM\\AddonPackages'];
        app.CheckLibraryFolder.mockResolvedValue({ kind: 'game', isRefused: true, message: 'This is the whole game folder.', suggestion: 'D:\\VaM\\AddonPackages' });
        render(<SetupDialog />);
        fireEvent.change(screen.getByLabelText('Folder'), { target: { value: 'D:\\VaM' } });
        expect(await screen.findByRole('alert')).toHaveTextContent('That folder is already one of your libraries.');
        expect(screen.queryByRole('button', { name: 'Use AddonPackages' })).toBeNull();
        library.libraries = [];
    });

    it('starts the web server only with a proper password', async () => {
        render(<SetupDialog />);
        press('Skip for now');
        press('Next');
        turnServerOn();
        expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
        typePasswords('short');
        expect(screen.getByText('The password must be at least 8 characters long.')).toBeInTheDocument();
        typePasswords('long enough', 'different');
        expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
        typePasswords('long enough');
        press('Finish');

        await waitFor(() => expect(app.StartServer).toHaveBeenCalled());
        expect(app.SetPassword.mock.invocationCallOrder[0]).toBeLessThan(app.StartServer.mock.invocationCallOrder[0]);
        expect(app.SetPassword).toHaveBeenCalledWith('long enough');
    });

    it('stays open and says why if the server cannot start', async () => {
        app.StartServer.mockRejectedValue('The port is in use.');
        render(<SetupDialog />);
        press('Skip for now');
        press('Next');
        turnServerOn();
        typePasswords('long enough');
        press('Finish');

        expect(await screen.findByRole('alert')).toHaveTextContent('The port is in use.');
        expect(app.FinishSetup).not.toHaveBeenCalled();
        expect(library.setNeedsSetup).not.toHaveBeenCalled();
    });
});
