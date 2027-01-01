import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VarPackage } from '../../types';
import { SelectionBar } from './SelectionBar';

const actions = { togglePackages: vi.fn(), handleDeleteClick: vi.fn() };
const selection = { selectedIds: new Set<string>(), isSelecting: true, selectAllPage: vi.fn(), clearSelection: vi.fn(), setContextMenu: vi.fn() };
const makePackage = (name: string, extra: Partial<VarPackage> = {}) => ({ filePath: name, fileName: name, size: 1024, isEnabled: true, ...extra }) as VarPackage;
const on = makePackage('on'), off = makePackage('off', { isEnabled: false }), broken = makePackage('broken', { isEnabled: false, isCorrupt: true }), other = makePackage('other');
const packages = [on, off, broken, other];

vi.mock('../../context/ActionContext', () => ({ useActionContext: () => actions }));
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
    });

    it('enables only the disabled packages that can be read, and disables only the enabled ones', () => {
        show();
        press('Enable 1');
        expect(actions.togglePackages).toHaveBeenLastCalledWith([off]);
        press('Disable 1');
        expect(actions.togglePackages).toHaveBeenLastCalledWith([on]);
    });

    it('asks to delete exactly the picked packages', () => {
        show();
        press('Delete 3…');
        expect(actions.handleDeleteClick).toHaveBeenCalledWith(on, [on, off, broken]);
    });

    it('stays away while nothing is being picked', () => {
        selection.isSelecting = false;
        expect(show().container).toBeEmptyDOMElement();
    });
});
