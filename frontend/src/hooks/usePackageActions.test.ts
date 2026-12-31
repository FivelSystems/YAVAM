import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePackageActions } from './usePackageActions';
import { VarPackage } from '../types';
import { stubMemoryLocalStorage } from '../test/memoryStorage';

const REFUSAL = 'A copy of this package already exists in the library; remove or resolve the duplicate first.';
const LIBRARY = '/library/main';

const makePackage = (fileName: string, isEnabled: boolean): VarPackage =>
    ({ filePath: `${LIBRARY}/${fileName}`, fileName, isEnabled } as VarPackage);

function jsonResponse(status: number, body: unknown) {
    return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function setup(packages: VarPackage[], selected: string[] = []) {
    const setPackages = vi.fn();
    const addToast = vi.fn();
    const hook = renderHook(() => usePackageActions(
        packages, setPackages, LIBRARY, vi.fn(), new Set(selected), vi.fn(), vi.fn(), addToast
    ));
    return { ...hook, setPackages, addToast };
}

describe('usePackageActions toggle refusals', () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
        stubMemoryLocalStorage();
        fetchMock.mockReset();
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(console, 'error').mockImplementation(() => { });
    });

    afterEach(() => {
        delete (window as any).go;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('shows the server reason and leaves the list untouched when the web toggle is refused', async () => {
        fetchMock.mockResolvedValue(jsonResponse(409, { success: false, message: REFUSAL }));
        const target = makePackage('A.B.1.var', true);
        const { result, setPackages, addToast } = setup([target]);

        await act(async () => { await result.current.togglePackage(target); });

        expect(addToast).toHaveBeenCalledWith(`Failed to toggle: ${REFUSAL}`, 'error');
        expect(setPackages).not.toHaveBeenCalled();
        expect(result.current.collisionData.open).toBe(false);
    });

    it('shows the rejection text and leaves the list untouched when the desktop toggle is refused', async () => {
        (window as any).go = { main: { App: { TogglePackage: vi.fn().mockRejectedValue(REFUSAL) } } };
        const target = makePackage('A.B.1.var', true);
        const { result, setPackages, addToast } = setup([target]);

        await act(async () => { await result.current.togglePackage(target); });

        expect(addToast).toHaveBeenCalledWith(`Failed to toggle: ${REFUSAL}`, 'error');
        expect(setPackages).not.toHaveBeenCalled();
    });

    it('flips the package only after the backend confirms', async () => {
        const renamed = `${LIBRARY}/A.B.1.var.disabled`;
        fetchMock.mockResolvedValue(jsonResponse(200, { success: true, newPath: renamed }));
        const target = makePackage('A.B.1.var', true);
        const { result, setPackages, addToast } = setup([target]);

        await act(async () => { await result.current.togglePackage(target); });

        expect(addToast).toHaveBeenCalledWith('Package disabled', 'success');
        const apply = setPackages.mock.calls[0][0] as (prev: VarPackage[]) => VarPackage[];
        expect(apply([target])[0]).toMatchObject({ isEnabled: false, filePath: renamed });
    });

    it('keeps the selection on the renamed file', async () => {
        const renamed = `${LIBRARY}/A.B.1.var.disabled`;
        fetchMock.mockResolvedValue(jsonResponse(200, { success: true, newPath: renamed }));
        const target = makePackage('A.B.1.var', true);
        const setSelectedIds = vi.fn(), setSelectedPackage = vi.fn();
        const { result } = renderHook(() => usePackageActions(
            [target], vi.fn(), LIBRARY, vi.fn(), new Set([target.filePath]), setSelectedIds, setSelectedPackage, vi.fn()
        ));

        await act(async () => { await result.current.togglePackage(target); });

        expect([...setSelectedIds.mock.calls[0][0](new Set([target.filePath, 'other']))]).toEqual([renamed, 'other']);
        expect(setSelectedPackage.mock.calls[0][0](target)).toMatchObject({ filePath: renamed, isEnabled: false });
        const other = makePackage('C.D.1.var', true);
        expect(setSelectedPackage.mock.calls[0][0](other)).toBe(other);
    });

    it('reports why part of a bulk toggle was refused and flips only the packages that succeeded', async () => {
        const accepted = makePackage('A.B.1.var', true);
        const refused = makePackage('C.D.1.var', true);
        fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
            const { filePath } = JSON.parse(init.body as string);
            return filePath === refused.filePath
                ? jsonResponse(409, { success: false, message: REFUSAL })
                : jsonResponse(200, { success: true, newPath: `${filePath}.disabled` });
        });
        const { result, setPackages, addToast } = setup([accepted, refused], [accepted.filePath, refused.filePath]);

        await act(async () => { await result.current.handleBulkToggle(accepted); });

        expect(addToast).toHaveBeenCalledWith('Toggled 1 package(s) (1 failed)', 'success');
        expect(addToast).toHaveBeenCalledWith(`Not toggled: ${REFUSAL}`, 'warning');
        const apply = setPackages.mock.calls[0][0] as (prev: VarPackage[]) => VarPackage[];
        const [first, second] = apply([accepted, refused]);
        expect(first.isEnabled).toBe(false);
        expect(second.isEnabled).toBe(true);
    });

    it('reports the reason when every package in a bulk toggle is refused', async () => {
        fetchMock.mockResolvedValue(jsonResponse(409, { success: false, message: REFUSAL }));
        const first = makePackage('A.B.1.var', true);
        const second = makePackage('C.D.1.var', true);
        const { result, setPackages, addToast } = setup([first, second], [first.filePath, second.filePath]);

        await act(async () => { await result.current.handleBulkToggle(first); });

        expect(addToast).toHaveBeenCalledWith(`All toggles failed: ${REFUSAL}`, 'error');
        expect(setPackages).not.toHaveBeenCalled();
    });
});

describe('usePackageActions optimization merge (web mode)', () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
        stubMemoryLocalStorage();
        fetchMock.mockReset();
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(console, 'error').mockImplementation(() => { });
    });

    afterEach(() => {
        delete (window as any).go;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    // Regression test for #110: a collision at the destination must never cost
    // the only surviving copy of the package.
    it('does not delete the keeper when moving it to the root collides with an existing file', async () => {
        const keep: VarPackage = {
            filePath: `${LIBRARY}/sub/A.B.1.var`,
            fileName: 'A.B.1.var',
            isEnabled: true,
            size: 1000,
            meta: { creator: 'A', packageName: 'B', version: '1' }
        } as VarPackage;

        fetchMock.mockImplementation(async (url: string) => {
            if (url === '/api/install') {
                return jsonResponse(200, { success: true, collisions: ['A.B.1.var'] });
            }
            throw new Error(`Unexpected call to ${url}`);
        });

        const { result } = setup([keep]);

        act(() => {
            result.current.setOptimizationData({
                open: true,
                mergePlan: [{ keep, delete: [] }],
                resolveGroups: []
            });
        });

        await act(async () => {
            await result.current.handleConfirmOptimization(true, 'none', {});
        });

        const deleteCalls = fetchMock.mock.calls.filter(([url]) => url === '/api/delete');
        expect(deleteCalls).toHaveLength(0);
        expect(result.current.optimizationProgress.spaceSaved).toBe(0);
        expect(result.current.optimizationProgress.errors.some(e => e.includes('A.B.1.var'))).toBe(true);
    });
});

describe('usePackageActions optimization safety', () => {
    const fetchMock = vi.fn();
    const REMOVED_PATHS = () => fetchMock.mock.calls
        .filter(([url]) => url === '/api/delete')
        .map(([, init]) => JSON.parse(init.body).filePath);

    const makeVersion = (relativePath: string, version: string, extra: Partial<VarPackage> = {}): VarPackage => ({
        filePath: `${LIBRARY}/${relativePath}`,
        fileName: relativePath.split('/').pop()!,
        isEnabled: !relativePath.endsWith('.disabled'),
        size: 1000,
        meta: { creator: 'A', packageName: 'B', version },
        ...extra
    } as VarPackage);

    const makeUnnamed = (fileName: string): VarPackage =>
        makeVersion(fileName, '', { meta: { creator: '', packageName: '', version: '' } } as Partial<VarPackage>);

    beforeEach(() => {
        stubMemoryLocalStorage();
        fetchMock.mockReset();
        fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
            const body = JSON.parse(init.body as string);
            if (url === '/api/toggle') {
                const newPath = body.enable ? body.filePath.replace(/\.disabled$/, '') : `${body.filePath}.disabled`;
                return jsonResponse(200, { success: true, newPath });
            }
            return jsonResponse(200, { success: true, collisions: [] });
        });
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(console, 'error').mockImplementation(() => { });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('never treats unrelated files without a readable name as copies of each other', () => {
        const packages = [makeUnnamed('first.var'), makeUnnamed('second.var')];
        const { result } = setup(packages);

        act(() => result.current.handleSingleResolve(packages[0]));

        expect(result.current.optimizationData.mergePlan).toEqual([]);
        expect(result.current.optimizationData.resolveGroups).toEqual([]);
    });

    it('does not merge unrelated unnamed files in place', async () => {
        const packages = [makeUnnamed('first.var'), makeUnnamed('second.var')];
        const { result } = setup(packages);

        await act(async () => { await result.current.handleInstantMerge(packages[0], true); });

        expect(REMOVED_PATHS()).toEqual([]);
    });

    it('never keeps an unreadable newer version over a healthy older one', async () => {
        const healthy = makeVersion('A.B.1.var', '1');
        const broken = makeVersion('A.B.2.var', '2', { isCorrupt: true, size: 10 });
        const { result } = setup([healthy, broken]);

        act(() => result.current.handleSingleResolve(healthy));
        await act(async () => { await result.current.handleConfirmOptimization(true, 'delete-older', {}); });

        expect(REMOVED_PATHS()).toEqual([]);
    });

    it('keeps the enabled copy when the library root only holds a disabled one', () => {
        const disabledInRoot = makeVersion('A.B.1.var.disabled', '1');
        const enabledInFolder = makeVersion('sub/A.B.1.var', '1');
        const { result } = setup([disabledInRoot, enabledInFolder]);

        act(() => result.current.handleSingleResolve(disabledInRoot));

        expect(result.current.optimizationData.mergePlan[0].keep.filePath).toBe(enabledInFolder.filePath);
    });

    it('plans the clean-up of the whole library', () => {
        const { result } = setup([makeVersion('A.B.1.var', '1'), makeVersion('A.B.2.var', '2')]);

        act(() => result.current.handleLibraryCleanup());

        expect(result.current.optimizationData.open).toBe(true);
        expect(result.current.optimizationData.resolveGroups).toHaveLength(1);
    });

    it('says so when the library has nothing to clean up', () => {
        const { result, addToast } = setup([makeVersion('A.B.1.var', '1')]);

        act(() => result.current.handleLibraryCleanup());

        expect(result.current.optimizationData.open).toBe(false);
        expect(addToast).toHaveBeenCalledWith(expect.stringContaining('Nothing to clean up'), 'info');
    });

    it('refuses to plan while a package has not been read, however it is opened', async () => {
        const older = makeVersion('A.B.1.var', '1', { scanPhase: 'analyzed' });
        const unread = makeVersion('A.B.2.var', '2', { scanPhase: 'discovered' });
        const { result, addToast } = setup([older, unread]);

        act(() => result.current.handleLibraryCleanup());
        act(() => result.current.handleSingleResolve(older));
        await act(async () => { await result.current.handleSidebarAction('resolve-all', 'creator', 'A'); });

        expect(result.current.optimizationData.open).toBe(false);
        expect(addToast).toHaveBeenCalledTimes(3);
        expect(addToast).toHaveBeenCalledWith(expect.stringContaining('not been read yet'), 'warning');
    });
    it('reports a refused rename instead of claiming success', async () => {
        const older = makeVersion('A.B.1.var', '1');
        const newer = makeVersion('A.B.2.var', '2');
        fetchMock.mockResolvedValue(jsonResponse(409, { success: false, message: REFUSAL }));
        const { result, addToast } = setup([older, newer]);

        act(() => result.current.handleSingleResolve(older));
        await act(async () => { await result.current.handleConfirmOptimization(false, 'latest', {}); });

        expect(result.current.optimizationProgress.errors.some(e => e.includes('A.B.1.var'))).toBe(true);
        expect(addToast).not.toHaveBeenCalledWith('Optimization Completed Successfully', 'success');
    });

    it('leaves the older versions alone when the newest one cannot be enabled', async () => {
        const older = makeVersion('A.B.1.var', '1');
        const newer = makeVersion('A.B.2.var.disabled', '2');
        fetchMock.mockImplementation(async (url: string) => url === '/api/toggle'
            ? jsonResponse(409, { success: false, message: REFUSAL })
            : jsonResponse(200, { success: true }));
        const { result } = setup([older, newer]);

        act(() => result.current.handleSingleResolve(older));
        await act(async () => { await result.current.handleConfirmOptimization(false, 'delete-older', {}); });

        expect(REMOVED_PATHS()).toEqual([]);
    });
});