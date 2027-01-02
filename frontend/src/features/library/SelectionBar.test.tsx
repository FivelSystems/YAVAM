import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { fakePocket } from '../../test/fakePocket';
import { VarPackage } from '../../types';
import { SelectionBar } from './SelectionBar';

const selection = { selectedIds: new Set<string>(), isSelecting: true, selectAllPage: vi.fn(), clearSelection: vi.fn(), setContextMenu: vi.fn() };
const access = { canEdit: () => true, canDownload: () => true };
const makePackage = (name: string, extra: Partial<VarPackage> = {}) => ({ filePath: name, fileName: name, size: 1024, isEnabled: true, ...extra }) as VarPackage;
const on = makePackage('on'), off = makePackage('off', { isEnabled: false }), broken = makePackage('broken', { isEnabled: false, isCorrupt: true }), other = makePackage('other');
const packages = [on, off, broken, other];

vi.mock('../pocket/PocketContext', async () => ({ usePocket: () => fakePocket }));
vi.mock('../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => access }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ libraryOf: () => 'lib' }) }));
vi.mock('../../context/SelectionContext', () => ({ useSelectionContext: () => selection }));
vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => ({ packages }) }));
vi.mock('../../context/FilterContext', () => ({ useFilterContext: () => ({ filteredPkgs: packages, itemsPerPage: 25 }) }));

const show = () => render(<SelectionBar privacy={{ censorThumbnails: false, blurAmount: 10, hidePackageNames: false, hideCreatorNames: false }} />);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('SelectionBar', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        selection.selectedIds = new Set(['on', 'off', 'broken']);
        selection.isSelecting = true;
        access.canEdit = access.canDownload = () => true;
    });

    it('enables only the disabled packages that can be read, and disables only the enabled ones', () => {
        show();
        press('Enable 1…');
        expect(fakePocket.act).toHaveBeenLastCalledWith('enable', [off]);
        press('Disable 1…');
        expect(fakePocket.act).toHaveBeenLastCalledWith('disable', [on]);
    });

    it('asks to delete exactly the picked packages', () => {
        show();
        press('Delete 3…');
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [on, off, broken]);
    });

    it('puts them in the pocket and ends the selection', () => {
        show();
        press('Add to pocket');
        expect(fakePocket.addToPocket).toHaveBeenCalledWith([on, off, broken]);
        expect(selection.clearSelection).toHaveBeenCalled();
    });

    it('offers nothing this device may not do', () => {
        access.canEdit = access.canDownload = () => false;
        show();
        expect(screen.getAllByRole('button').map(button => button.getAttribute('aria-label') ?? button.textContent)).toEqual(['Select the page', 'More actions for the selection', 'Clear selection']);
    });

    it('stays away while nothing is being picked', () => {
        selection.isSelecting = false;
        expect(show().container).toBeEmptyDOMElement();
    });
});
