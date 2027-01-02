import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Outsider, SwitchPlan } from '../../services/librarySwitch';
import { Library } from '../../types';
import { PausedBanner } from './PausedNote';
import { SwitchLibraryDialog } from './SwitchLibraryDialog';

const GAME = 'D:\\VaM', PACKAGES = 'D:\\VaM\\AddonPackages';
const host = vi.hoisted(() => ({ isHost: true, app: { PlanLibrarySwitch: vi.fn(), SwitchLibrary: vi.fn() } }));
const windows = vi.hoisted(() => ({ open: vi.fn(), close: vi.fn(), closeAll: vi.fn() }));
const library = vi.hoisted(() => ({ librarySettings: [] as Partial<Library>[], removeLibrary: vi.fn(async () => true), nameOf: (path: string) => (path.endsWith('AddonPackages') ? 'Packages' : 'Main') }));
const access = vi.hoisted(() => ({ canEdit: true }));
vi.mock('../../services/host', () => ({ hostApp: () => host.app, isHost: () => host.isHost }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => library }));
vi.mock('../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => ({ canEdit: () => access.canEdit, isPaused: () => Boolean(library.librarySettings[0]?.pause) }) }));
vi.mock('../library-manager/LibraryWindowContext', () => ({ useLibraryWindow: () => windows }));
vi.mock('../pocket/components/PlanPicture', () => ({ PlanPicture: () => <i /> }));

const privacy = { censorThumbnails: false, blurAmount: 0, hidePackageNames: false, hideCreatorNames: false };
const outsider = (fileName: string, stays: Outsider['stays'] = '', folder = ''): Outsider => ({ filePath: `${GAME}\\${fileName}`, fileName, folder, size: 1, stays });
const plan = (extra: Partial<SwitchPlan> = {}): SwitchPlan => ({ kind: 'game', target: PACKAGES, isTwin: false, isUnscanned: false, outsiders: [], ...extra });
const show = async (shown: SwitchPlan) => {
    host.app.PlanLibrarySwitch.mockResolvedValue(shown);
    await act(async () => { render(<SwitchLibraryDialog path={GAME} privacy={privacy} />); });
};
const press = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

describe('a library on a folder of the game', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        host.isHost = true;
        access.canEdit = true;
        library.librarySettings = [{ path: GAME, pause: 'game', canSwitch: true }];
    });

    it('is warned about, with the way out', async () => {
        render(<PausedBanner libraries={[GAME]} />);
        expect(screen.getByRole('status')).toHaveTextContent('Main is the game folder');
        await press('Fix it…');
        expect(windows.open).toHaveBeenCalledWith('switch', GAME);
    });

    it('asks for another folder if there is no AddonPackages', async () => {
        library.librarySettings = [{ path: GAME, pause: 'above', canSwitch: false }];
        render(<PausedBanner libraries={[GAME]} />);
        await press('Change folder…');
        expect(windows.open).toHaveBeenCalledWith('move', GAME);
    });

    it('tells other devices the reason only, and not those that cannot add anything', () => {
        host.isHost = false;
        const { rerender } = render(<PausedBanner libraries={[GAME]} />);
        expect(screen.getByRole('status')).toHaveTextContent('Adding packages to Main is paused');
        expect(screen.getByRole('status')).not.toHaveTextContent(GAME);
        expect(screen.queryByRole('button')).toBeNull();
        access.canEdit = false;
        rerender(<PausedBanner libraries={[GAME]} />);
        expect(screen.queryByRole('status')).toBeNull();
    });

    it('moves only what can be moved, after showing all of it', async () => {
        await show(plan({ outsiders: [outsider('A.Loose.1.var'), outsider('A.Twice.1.var', 'taken'), outsider('A.Saved.2.var', 'own-files', 'Saves')] }));
        expect(screen.getAllByText('Stays')).toHaveLength(2);
        expect(screen.getByText(/same name already in AddonPackages/)).toBeInTheDocument();
        await press('Move 1 and switch');
        expect(host.app.SwitchLibrary).toHaveBeenCalledExactlyOnceWith(GAME, [`${GAME}\\A.Loose.1.var`]);
        expect(windows.closeAll).toHaveBeenCalled();
    });

    it('can switch without moving anything', async () => {
        await show(plan({ outsiders: [outsider('A.Loose.1.var')] }));
        fireEvent.click(screen.getByRole('radio', { name: /Only switch/ }));
        expect(screen.queryByText('Moves')).toBeNull();
        await press('Switch');
        expect(host.app.SwitchLibrary).toHaveBeenCalledExactlyOnceWith(GAME, []);
    });

    it('only offers to take it off the list if AddonPackages is a library already', async () => {
        await show(plan({ isTwin: true, outsiders: [outsider('A.Loose.1.var')] }));
        expect(screen.getByText('No file is deleted.')).toBeInTheDocument();
        expect(screen.queryByText('Moves')).toBeNull();
        await press('Remove from the list');
        expect(library.removeLibrary).toHaveBeenCalledWith(GAME);
        expect(host.app.SwitchLibrary).not.toHaveBeenCalled();
    });

    it('stays open and says why if it is refused', async () => {
        host.app.SwitchLibrary.mockRejectedValueOnce('this library is being worked on');
        await show(plan({ isUnscanned: true }));
        expect(screen.getByText(/not read completely yet/)).toBeInTheDocument();
        await press('Switch');
        expect(screen.getByRole('alert')).toHaveTextContent('This library is being worked on.');
        expect(windows.closeAll).not.toHaveBeenCalled();
    });
});
