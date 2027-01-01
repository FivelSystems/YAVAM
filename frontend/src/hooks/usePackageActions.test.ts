import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { stubMemoryLocalStorage } from '../test/memoryStorage';
import { VarPackage } from '../types';
import { usePackageActions } from './usePackageActions';

const REFUSAL = 'A copy of this package already exists in the library; remove or resolve the duplicate first.';
const LIBRARY = '/library/main';

const makePackage = (fileName: string, isEnabled = true, extra: Partial<VarPackage> = {}): VarPackage =>
    ({ filePath: `${LIBRARY}/${fileName}`, fileName, isEnabled, meta: { creator: 'A', packageName: 'B', version: '1' }, ...extra } as VarPackage);

const jsonResponse = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function setup() {
    const mocks = { setPackages: vi.fn(), setSelectedIds: vi.fn(), setSelectedPackage: vi.fn(), addToast: vi.fn(() => '') };
    const { result } = renderHook(() => usePackageActions({ ...mocks, libraryOf: () => LIBRARY }));
    return { actions: result.current, ...mocks };
}

describe('usePackageActions', () => {
    const fetchMock = vi.fn();

    beforeEach(() => {
        stubMemoryLocalStorage();
        fetchMock.mockReset();
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        delete (window as any).go;
        vi.unstubAllGlobals();
    });

    it('shows the server reason and leaves the list untouched when the web toggle is refused', async () => {
        fetchMock.mockResolvedValue(jsonResponse(409, { success: false, message: REFUSAL }));
        const { actions, setPackages, addToast } = setup();
        await act(() => actions.togglePackage(makePackage('A.B.1.var')));
        expect(addToast).toHaveBeenCalledWith(`The package was not disabled: ${REFUSAL}`, 'error');
        expect(setPackages).not.toHaveBeenCalled();
    });

    it('shows the rejection text and leaves the list untouched when the desktop toggle is refused', async () => {
        (window as any).go = { main: { App: { TogglePackage: vi.fn().mockRejectedValue(REFUSAL) } } };
        const { actions, setPackages, addToast } = setup();
        await act(() => actions.togglePackage(makePackage('A.B.1.var', false)));
        expect(addToast).toHaveBeenCalledWith(`The package was not enabled: ${REFUSAL}`, 'error');
        expect(setPackages).not.toHaveBeenCalled();
    });

    it('flips the package only after the backend confirms, and the selection follows the renamed file', async () => {
        const target = makePackage('A.B.1.var');
        const other = makePackage('C.D.1.var');
        const renamed = `${target.filePath}.disabled`;
        fetchMock.mockResolvedValue(jsonResponse(200, { success: true, newPath: renamed }));
        const { actions, setPackages, setSelectedIds, setSelectedPackage, addToast } = setup();

        await act(() => actions.togglePackage(target));

        expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ filePath: target.filePath, enable: false, libraryPath: LIBRARY });
        expect(addToast).toHaveBeenCalledWith('Package disabled', 'success');
        expect(setPackages.mock.calls[0][0]([target, other])).toEqual([{ ...target, isEnabled: false, filePath: renamed }, other]);
        expect([...setSelectedIds.mock.calls[0][0](new Set([target.filePath, 'other']))]).toEqual([renamed, 'other']);
        expect(setSelectedPackage.mock.calls[0][0](target)).toMatchObject({ filePath: renamed, isEnabled: false });
        expect(setSelectedPackage.mock.calls[0][0](other)).toBe(other);
    });

    it('marks every version of a package at once, and takes it back when it was not saved', async () => {
        const first = makePackage('A.B.1.var'), second = makePackage('A.B.2.var'), stranger = makePackage('C.D.1.var', true, { meta: { creator: 'C', packageName: 'D', version: '1' } as VarPackage['meta'] });
        fetchMock.mockResolvedValue(jsonResponse(500, { success: false, message: 'The database is locked' }));
        const { actions, setPackages, addToast } = setup();

        await act(() => actions.setPackageFavorite(first, true));

        expect(setPackages.mock.calls[0][0]([first, second, stranger]).map((pkg: VarPackage) => pkg.isFavorite)).toEqual([true, true, undefined]);
        expect(setPackages.mock.calls[1][0]([first, second]).map((pkg: VarPackage) => pkg.isFavorite)).toEqual([false, false]);
        expect(addToast).toHaveBeenCalledWith('This was not saved: The database is locked', 'error');
    });
});
