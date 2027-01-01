import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDiscover } from '../../../test/fakeDiscover';
import { fireEvent, render, screen } from '@testing-library/react';
import { fakePocket } from '../../../test/fakePocket';
import { VarPackage } from '../../../types';
import { PackageMenu } from './PackageMenu';

vi.mock('../../../features/discover/DiscoverContext', () => ({ useDiscover: () => fakeDiscover }));

const LIBRARY = 'C:/lib', OTHER = 'C:/other';
const makePackage = (path: string, extra: Partial<VarPackage> = {}) =>
    ({ filePath: path, fileName: path.split('/').pop(), size: 100, isEnabled: true, meta: { creator: 'Someone', packageName: 'Dress', version: '1' }, ...extra }) as unknown as VarPackage;

let packages: VarPackage[] = [];
const access = { canEdit: (_library: string) => true, canDownload: (_library: string) => true };
const actions = { handleOpenFolder: vi.fn(), handleCopyPath: vi.fn(), handleCopyFiles: vi.fn(), handleCutFile: vi.fn(), setPackageRating: vi.fn(), setPackageFavorite: vi.fn() };
const selection = {
    contextMenu: { open: true, x: 0, y: 0, pkg: null as VarPackage | null, mode: 'anchored' },
    setContextMenu: vi.fn(), selectedIds: new Set<string>(), isSelecting: false, toggleSelected: vi.fn(),
};
const view = { screen: 'library' };
vi.mock('../../../context/ScreenContext', () => ({ useScreenContext: () => view }));
vi.mock('../../pocket/PocketContext', () => ({ usePocket: () => fakePocket }));
vi.mock('../../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => access }));
vi.mock('../../../context/ActionContext', () => ({ useActionContext: () => actions }));
vi.mock('../../../context/PackageContext', () => ({ usePackageContext: () => ({ packages }) }));
vi.mock('../../../context/SelectionContext', () => ({ useSelectionContext: () => selection }));
vi.mock('../../../context/LibraryContext', () => ({
    useLibraryContext: () => ({ libraries: [LIBRARY, OTHER], libraryOf: (path: string) => (path.startsWith(OTHER) ? OTHER : LIBRARY) }),
}));

const open = (pkg: VarPackage, rest: VarPackage[] = [], selected: VarPackage[] = []) => {
    packages = [pkg, ...rest];
    selection.contextMenu.pkg = pkg;
    selection.selectedIds = new Set(selected.map(({ filePath }) => filePath));
    render(<PackageMenu privacy={{ hidePackageNames: false, hideCreatorNames: false }} />);
};
const names = () => screen.queryAllByRole('menuitem').map(item => item.querySelector('span')?.textContent);
const press = (name: RegExp) => fireEvent.click(screen.getByRole('menuitem', { name }));

describe('PackageMenu', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        selection.contextMenu.mode = 'anchored';
        view.screen = 'library';
        access.canEdit = access.canDownload = () => true;
        (window as any).go = { main: { App: {} } };
    });

    it('leaves the selection of the grid alone on other screens', () => {
        view.screen = 'cleanup';
        const pkg = makePackage(`${LIBRARY}/Dress.var`), other = makePackage(`${LIBRARY}/Hat.var`);
        open(pkg, [other], [pkg, other]);
        expect(names()).not.toContain('Select');
        press(/^Delete…/);
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [pkg]);
    });

    it('keeps this copy and hands over only the others in the same library', () => {
        const kept = makePackage(`${LIBRARY}/a/Dress.var`, { isExactDuplicate: true });
        const twin = makePackage(`${LIBRARY}/b/Dress.var`, { isExactDuplicate: true });
        const elsewhere = makePackage(`${OTHER}/Dress.var`);
        open(kept, [twin, elsewhere]);
        expect(names()).not.toContain('Keep only the copy in the main folder…');
        press(/Keep only this copy/);
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [twin]);
    });

    it('can keep the copy in the main folder from any other copy', () => {
        const here = makePackage(`${LIBRARY}/a/Dress.var`, { isExactDuplicate: true });
        const main = makePackage(`${LIBRARY}/Dress.var`, { isExactDuplicate: true });
        const third = makePackage(`${LIBRARY}/b/Dress.var`, { isExactDuplicate: true });
        open(here, [main, third]);
        press(/main folder/);
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [here, third]);
    });

    it('acts on the whole selection when opened on a part of it', () => {
        const on = makePackage(`${LIBRARY}/on.var`), off = makePackage(`${LIBRARY}/off.var`, { isEnabled: false }), loose = makePackage(`${LIBRARY}/loose.var`);
        open(on, [off, loose], [on, off]);
        expect(screen.getByText('2 packages selected')).toBeTruthy();
        press(/Disable 1…/);
        expect(fakePocket.act).toHaveBeenCalledWith('disable', [on]);
        press(/Delete 2…/);
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [on, off]);
    });

    it('offers no switch for a file that cannot be read', () => {
        open(makePackage(`${LIBRARY}/broken.var`, { isCorrupt: true }));
        expect(names().filter(name => /^(En|Dis)able/.test(name ?? ''))).toEqual([]);
        expect(names()).toContain('Delete…');
    });

    it('leaves a guest only what changes nothing', () => {
        delete (window as any).go;
        access.canEdit = access.canDownload = () => false;
        open(makePackage(`${LIBRARY}/a.var`));
        expect(names()).toEqual(['Select', 'Copy path']);
    });

    it('offers no way to install into a library that may not be changed', () => {
        access.canEdit = library => library === LIBRARY;
        open(makePackage(`${LIBRARY}/a.var`));
        expect(names()).not.toContain('Install to other libraries…');
    });

    it('shows the same actions in a sheet on phones', () => {
        selection.contextMenu.mode = 'sheet';
        open(makePackage(`${LIBRARY}/a.var`));
        fireEvent.click(screen.getByRole('button', { name: 'Delete with dependencies…' }));
        expect(fakePocket.act).toHaveBeenCalledWith('delete', packages, { includesDependencies: true });
        expect(selection.setContextMenu).toHaveBeenCalledWith(expect.objectContaining({ open: false }));
    });
});
