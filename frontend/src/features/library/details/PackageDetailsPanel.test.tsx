import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDiscover } from '../../../test/fakeDiscover';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { fakePocket, fullAccess } from '../../../test/fakePocket';
import { VarPackage } from '../../../types';
import { PackageDetailsPanel, PanelPrivacy } from './PackageDetailsPanel';

vi.mock('../../../features/discover/DiscoverContext', () => ({ useDiscover: () => fakeDiscover }));

const actions = {
    togglePackage: vi.fn(),
    handleCopyPath: vi.fn(), setPackageRating: vi.fn(), setPackageFavorite: vi.fn(),
};
let packages: VarPackage[] = [];
const access = { isGuest: false };
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => access }));
vi.mock('../../../context/ActionContext', () => ({ useActionContext: () => actions }));
vi.mock('../../../context/LibraryContext', () => ({ useLibraryContext: () => ({ isMixed: false, libraryOf: () => 'C:/lib', nameOf: (path: string) => path.split(/[\\/]/).pop() }) }));
vi.mock('../../../context/PackageContext', () => ({ usePackageContext: () => ({ packages }) }));

vi.mock('../../pocket/PocketContext', () => ({ usePocket: () => fakePocket }));
vi.mock('../../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => fullAccess }));

const makePackage = (name: string, extra: Partial<VarPackage> = {}): VarPackage => ({
    filePath: `C:/lib/Maker.${name}.1.var`, fileName: `Maker.${name}.1.var`, size: 1024,
    meta: { creator: 'Maker', packageName: name, version: '1' },
    thumbnailPath: '', isEnabled: true, hasThumbnail: false, missingDeps: [], isDuplicate: false, isExactDuplicate: false,
    type: 'Scene', categories: [], scanPhase: 'analyzed', ...extra,
});

const NO_PRIVACY: PanelPrivacy = { censorThumbnails: false, blurAmount: 10, hidePackageNames: false, hideCreatorNames: false };
const handlers = { onClose: vi.fn(), onLocate: vi.fn(), onToggleCreatorFilter: vi.fn(), onRelatedClick: vi.fn(), onShowMenu: vi.fn() };
const app = { GetPackageContents: vi.fn(), LocateDependencies: vi.fn(), FindOwnFilesUsing: vi.fn() };

const show = (pkg: VarPackage, props: Partial<React.ComponentProps<typeof PackageDetailsPanel>> = {}) => {
    packages = [pkg, ...packages];
    return render(<PackageDetailsPanel pkg={pkg} privacy={NO_PRIVACY} isOffScreen={false} isCreatorFiltered={false} {...handlers} {...props} />);
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('PackageDetailsPanel', () => {
    beforeEach(() => {
        packages = [];
        vi.clearAllMocks();
        app.GetPackageContents.mockResolvedValue([]);
        app.LocateDependencies.mockResolvedValue({});
        app.FindOwnFilesUsing.mockResolvedValue({ state: 'done', use: null });
        access.isGuest = false;
        (window as any).go = { main: { App: app } };
    });
    afterEach(() => {
        cleanup();
        delete (window as any).go;
    });

    it('leads with enable or disable when nothing is wrong', () => {
        const pkg = makePackage('Fine');
        show(pkg);
        fireEvent.click(button('Disable'));
        expect(actions.togglePackage).toHaveBeenCalledWith(pkg);
        expect(screen.queryByRole('note')).toBeNull();
    });

    it('offers to delete only this package when it is corrupt', () => {
        const pkg = makePackage('Broken', { isCorrupt: true });
        show(pkg);
        fireEvent.click(button('Delete…'));
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [pkg]);
        expect(screen.queryByRole('button', { name: 'Enable' })).toBeNull();
    });

    it('names the own files that use the package', async () => {
        app.FindOwnFilesUsing.mockResolvedValue({ state: 'done', use: { count: 1, files: [{ name: 'Evening', kind: 'scene', folder: 'Saves/scene', game: 'Game' }] } });
        show(makePackage('Dress'));
        const usedBy = within(screen.getByRole('region', { name: 'Used by' }));
        expect(await usedBy.findByText('Evening')).toBeTruthy();
        expect(usedBy.getByText('Scene · Saves / scene')).toBeTruthy();
        expect(usedBy.queryByText('No package depends on it.')).toBeNull();
    });

    it('hides the names of own files when privacy asks for it', async () => {
        app.FindOwnFilesUsing.mockResolvedValue({ state: 'done', use: { count: 1, files: [{ name: 'Evening', kind: 'scene', folder: 'Saves/scene/Private', game: 'Game' }] } });
        const { container } = show(makePackage('Dress'), { privacy: { ...NO_PRIVACY, hidePackageNames: true } });
        expect(await screen.findByText('Hidden name')).toBeTruthy();
        expect(container.innerHTML).not.toMatch(/Evening|Private/);
    });

    it('does not call a package unused while own files are not read', async () => {
        app.FindOwnFilesUsing.mockResolvedValue({ state: 'reading', use: null });
        show(makePackage('Dress'));
        expect((await screen.findByText(/still being read/)).textContent).toContain('this package');
    });

    it('asks nothing about own files for a guest', () => {
        access.isGuest = true;
        show(makePackage('Dress'));
        expect(app.FindOwnFilesUsing).not.toHaveBeenCalled();
    });

    it('removes an old version', () => {
        const pkg = makePackage('Old', { isDuplicate: true });
        show(pkg);
        expect(screen.getByRole('note').textContent).toContain('Obsolete');
        fireEvent.click(button('Delete v1…'));
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [pkg]);
    });

    it('keeps the open copy of a duplicate and removes the others', () => {
        const twin = makePackage('Twice', { filePath: 'C:/lib/sub/Maker.Twice.1.var', isDuplicate: true, isExactDuplicate: true });
        packages = [twin];
        show(makePackage('Twice', { isDuplicate: true, isExactDuplicate: true }));
        expect(screen.getByRole('note').textContent).toContain('Duplicate');
        fireEvent.click(button('Keep only this copy…'));
        expect(fakePocket.act).toHaveBeenCalledWith('delete', [twin]);
    });

    it('puts the package in the pocket', () => {
        const pkg = makePackage('Fine');
        show(pkg);
        fireEvent.click(button('Add to pocket'));
        expect(fakePocket.addToPocket).toHaveBeenCalledWith([pkg]);
    });

    it('says how many dependencies are missing', () => {
        show(makePackage('Lacking', { missingDeps: ['A.B.1', 'C.D.2'] }));
        expect(screen.getByRole('note').textContent).toContain('2 dependencies are missing');
    });

    it('puts previews first and folds the rest away', async () => {
        app.GetPackageContents.mockResolvedValue([
            { filePath: 'a', fileName: 'plain.cs', type: 'Plugin', size: 1 },
            { filePath: 'b', fileName: 'one.json', type: 'Scene', size: 1, thumbnailBase64: 'AAAA' },
            { filePath: 'c', fileName: 'two.json', type: 'Look', size: 1, thumbnailBase64: 'BBBB' },
        ]);
        show(makePackage('Full'));
        fireEvent.click(await screen.findByRole('button', { name: 'Preview 2' }));
        expect(screen.getByText('Look · two.json')).toBeTruthy();
        expect(screen.getByText('1 item without a preview')).toBeTruthy();
    });

    it('labels dependencies by where they are, and hides built-in ones', async () => {
        packages = [makePackage('Here')];
        app.LocateDependencies.mockResolvedValue({ 'Other.Away.latest': { found: true, libraryPath: 'D:/Archive', isEnabled: true } });
        show(makePackage('Needy', { meta: { creator: 'Maker', packageName: 'Needy', version: '1', dependencies: { 'Maker.Here.1': {}, 'Other.Away.latest': {}, 'Lost.Thing.3': {}, 'vam.core.1': {} } } }));
        const list = within(screen.getByRole('region', { name: 'Dependencies' }));
        await waitFor(() => expect(list.getByText('Archive')).toBeTruthy());
        expect(list.getAllByRole('button').map(row => row.textContent)).toEqual(['HereMaker · v1', 'AwayOther · latestArchive', 'ThingLost · v3Missing']);
        fireEvent.click(list.getByText('Thing'));
        expect(handlers.onRelatedClick).toHaveBeenCalledWith('Lost.Thing.3');
    });

    it('asks the server on another device, and says less where it may not ask', async () => {
        delete (window as any).go;
        const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async url => new Response(JSON.stringify(String(url).includes('locate') ? { 'Other.Away.latest': { found: true, libraryPath: 'D:/Archive', isEnabled: true } } : [])));
        const needy = makePackage('Needy', { meta: { creator: 'Maker', packageName: 'Needy', version: '1', dependencies: { 'Other.Away.latest': {}, 'Lost.Thing.3': {} } } });
        show(needy);
        await waitFor(() => expect(screen.getByText('Archive')).toBeTruthy());
        expect(screen.getByText('Missing')).toBeTruthy();
        cleanup();

        access.isGuest = true;
        fetched.mockClear();
        show(needy);
        expect(screen.getAllByText('Not in this library')).toHaveLength(2);
        expect(fetched.mock.calls.filter(([url]) => String(url).includes('locate'))).toHaveLength(0);
        fetched.mockRestore();
    });

    it('filters a long list', () => {
        const names = Array.from({ length: 9 }, (_, i) => `maker.item${i}`);
        show(makePackage('Popular', { referencedBy: [...names, 'Maker.Item0'] }));
        const list = within(screen.getByRole('region', { name: 'Used by' }));
        expect(list.getAllByRole('button')).toHaveLength(9);
        fireEvent.change(list.getByLabelText('Filter Used by'), { target: { value: 'item3' } });
        expect(list.getAllByRole('button')).toHaveLength(1);
    });

    it('blurs images and hides names when privacy asks for it', async () => {
        app.GetPackageContents.mockResolvedValue([{ filePath: 'b', fileName: 'secret.json', type: 'Scene', size: 1, thumbnailBase64: 'AAAA' }]);
        const { container } = show(makePackage('Secret', { thumbnailBase64: 'CCCC' }), { privacy: { censorThumbnails: true, blurAmount: 20, hidePackageNames: true, hideCreatorNames: true } });
        await screen.findByRole('button', { name: 'Preview 2' });
        container.querySelectorAll('img').forEach(image => expect(image.style.filter).toBe('blur(20px)'));
        expect(screen.getByRole('heading', { name: 'Secret' }).className).toContain('opacity-0');
        expect(screen.getByText('Maker').className).toContain('opacity-0');
        expect(container.innerHTML).not.toContain('secret.json');
    });

    it('steps through the list and stops at its ends', () => {
        const onNext = vi.fn();
        show(makePackage('First'), { onNext });
        expect((button('Previous package') as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(button('Next package'));
        expect(onNext).toHaveBeenCalled();
    });
});
