import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSelection } from './useSelection';
import { VarPackage } from '../types';

const pkg = (name: string, version: string): VarPackage => ({
    filePath: `C:/lib/${name}.${version}.var`,
    fileName: `${name}.${version}.var`,
    size: 1024,
    isEnabled: true,
    isCorrupt: false,
    isDuplicate: false,
    isExactDuplicate: false,
    missingDeps: [],
    hasThumbnail: false,
    categories: [],
    meta: { creator: 'Creator', packageName: name, version, dependencies: {} },
} as unknown as VarPackage);

const packages = [pkg('Alpha', '1'), pkg('Beta', '2'), pkg('Gamma', '3')];

const setup = () => {
    const goToPage = () => { };
    return renderHook(() => useSelection(packages, 10, goToPage, 1));
};

describe('useSelection — multi-select mode', () => {
    it('opens the details panel on a plain click when the mode is off', () => {
        const { result } = setup();
        act(() => result.current.handlePackageClick(packages[0]));

        expect(result.current.isMultiSelectMode).toBe(false);
        expect(result.current.isDetailsPanelOpen).toBe(true);
        expect(result.current.selectedIds).toEqual(new Set([packages[0].filePath]));
    });

    it('toggles selection instead of opening details when the mode is on', () => {
        const { result } = setup();
        act(() => result.current.toggleMultiSelectMode());

        act(() => result.current.handlePackageClick(packages[0]));
        act(() => result.current.handlePackageClick(packages[1]));

        expect(result.current.isDetailsPanelOpen).toBe(false);
        expect(result.current.selectedPackage).toBeNull();
        expect(result.current.selectedIds).toEqual(new Set([packages[0].filePath, packages[1].filePath]));
    });

    it('deselects a card clicked a second time', () => {
        const { result } = setup();
        act(() => result.current.toggleMultiSelectMode());
        act(() => result.current.handlePackageClick(packages[0]));
        act(() => result.current.handlePackageClick(packages[0]));

        expect(result.current.selectedIds.size).toBe(0);
    });

    it('extends the selection with Shift-click from the last clicked card', () => {
        const { result } = setup();
        act(() => result.current.toggleMultiSelectMode());
        act(() => result.current.handlePackageClick(packages[0]));
        act(() => result.current.handlePackageClick(packages[2], { shiftKey: true } as React.MouseEvent));

        expect(result.current.selectedIds).toEqual(new Set([
            packages[0].filePath,
            packages[1].filePath,
            packages[2].filePath,
        ]));
    });

    it('clears the selection when the mode is switched off', () => {
        const { result } = setup();
        act(() => result.current.toggleMultiSelectMode());
        act(() => result.current.handlePackageClick(packages[0]));
        act(() => result.current.toggleMultiSelectMode());

        expect(result.current.isMultiSelectMode).toBe(false);
        expect(result.current.selectedIds.size).toBe(0);
        expect(result.current.isDetailsPanelOpen).toBe(false);
    });

    it('selects the whole page via selectAllPage', () => {
        const { result } = setup();
        act(() => result.current.toggleMultiSelectMode());
        act(() => { result.current.selectAllPage(); });

        expect(result.current.selectedIds.size).toBe(packages.length);
    });
});
