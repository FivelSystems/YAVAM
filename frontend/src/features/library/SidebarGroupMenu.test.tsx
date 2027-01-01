import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { STATUS_FILTERS } from '../../constants';
import { fakePocket } from '../../test/fakePocket';
import { VarPackage } from '../../types';
import { PackageGroupType } from '../../utils/packageGroup';
import { SidebarGroupMenu } from './SidebarGroupMenu';

const access = { canEdit: (_library: string) => true, canDownload: (_library: string) => true };
vi.mock('../pocket/PocketContext', () => ({ usePocket: () => fakePocket }));
vi.mock('../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => access }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ libraries: ['C:/lib', 'C:/other'], libraryOf: (path: string) => path.slice(0, path.lastIndexOf('/')) }) }));

const makePackage = (name: string, extra: Partial<VarPackage> = {}) =>
    ({ filePath: `C:/lib/${name}`, fileName: name, size: 100, isEnabled: true, isCorrupt: false, missingDeps: [], meta: { creator: 'Creator', packageName: name, version: '1' }, ...extra }) as unknown as VarPackage;
const on = makePackage('on'), off = makePackage('off', { isEnabled: false }), old = makePackage('old', { isDuplicate: true }), broken = makePackage('broken', { isCorrupt: true });

const show = (packages: VarPackage[], groupType: PackageGroupType = 'creator', groupKey = 'Creator') =>
    render(<SidebarGroupMenu anchor={{ x: 0, y: 0 }} groupType={groupType} groupKey={groupKey} packages={packages} onClose={vi.fn()} />);
const names = () => screen.queryAllByRole('menuitem').map(({ textContent }) => textContent);
const press = (name: string) => fireEvent.click(screen.getByRole('menuitem', { name }));

describe('SidebarGroupMenu', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        access.canEdit = access.canDownload = () => true;
    });

    it('says how many packages each action reaches, and hands over exactly those', () => {
        show([on, off, old, broken]);
        expect(names()).toEqual(['Add all to pocket', 'Enable 1…', 'Disable 2…', 'Download all…', 'Install all to other libraries…', 'Remove 1 old version…']);
        press('Enable 1…');
        expect(fakePocket.act).toHaveBeenCalledWith('enable', [off]);
    });

    it('hands over only old versions for removal', () => {
        show([on, old, broken]);
        press('Remove 1 old version…');
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [old]);
    });

    it('offers to delete corrupt packages only in their own group', () => {
        show([on, broken], 'status', STATUS_FILTERS.CORRUPT);
        press('Delete 1…');
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [broken]);
    });

    it('offers only what this device may do', () => {
        access.canEdit = () => false;
        show([on, off, old]);
        expect(names()).toEqual(['Add all to pocket', 'Download all…']);
    });

    it('has no divider without anything below it', () => {
        show([]);
        expect(names()).toEqual([]);
        expect(screen.queryByRole('separator')).toBeNull();
    });
});
