import { afterEach, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRandomPackage } from './useRandomPackage';

const packages = ['C:/a.var', 'C:/b.var', 'C:/c.var'].map(filePath => ({ filePath }));
const mocks = vi.hoisted(() => ({ press: () => {}, results: [] as { filePath: string }[], openPackage: vi.fn(), locatePackage: vi.fn() }));
vi.mock('../context/ScreenContext', () => ({ useLibraryKeybind: (_key: string, run: () => void) => { mocks.press = run; } }));
vi.mock('../context/FilterContext', () => ({ useFilterContext: () => ({ filteredPkgs: mocks.results, locatePackage: mocks.locatePackage }) }));
vi.mock('../context/LibraryContext', () => ({ useLibraryContext: () => ({ activeLibraryPath: 'C:/' }) }));
vi.mock('../context/SelectionContext', () => ({ useSelectionContext: () => ({ openPackage: mocks.openPackage }) }));

afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

it('opens the random package and shows that same one in the grid', () => {
    mocks.results = packages;
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    renderHook(() => useRandomPackage());
    mocks.press();
    expect(mocks.openPackage).toHaveBeenCalledWith(packages[1]);
    expect(mocks.locatePackage).toHaveBeenCalledWith('C:/b.var', 'C:/');
});

it('does nothing without results', () => {
    mocks.results = [];
    renderHook(() => useRandomPackage());
    mocks.press();
    expect(mocks.openPackage).not.toHaveBeenCalled();
});
