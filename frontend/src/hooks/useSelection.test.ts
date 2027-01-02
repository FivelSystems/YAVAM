import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { VarPackage } from '../types';
import { useSelection } from './useSelection';

const packages = ['A', 'B', 'C'].map(name => ({ filePath: name }) as VarPackage);
const [first, second] = packages;
const renderSelection = () => renderHook(() => useSelection(packages, 10, () => {}, 1)).result;
const pickedIn = (selection: ReturnType<typeof renderSelection>) => [...selection.current.selectedIds];

it('opens a package in the details and the grid at once', () => {
    const selection = renderSelection();
    act(() => selection.current.handlePackageClick(first));
    act(() => selection.current.openPackage(second));
    expect(selection.current.selectedPackage).toBe(second);
    expect(pickedIn(selection)).toEqual(['B']);
    expect(selection.current.isDetailsPanelOpen).toBe(true);
});

describe('picking packages with their tick', () => {
    it('does not count an open package as picking', () => {
        const selection = renderSelection();
        act(() => selection.current.handlePackageClick(first));
        expect(selection.current.isSelecting).toBe(false);
    });

    it('starts picking without opening the details', () => {
        const selection = renderSelection();
        act(() => selection.current.toggleSelected(first));
        expect(selection.current.isSelecting).toBe(true);
        expect(selection.current.isDetailsPanelOpen).toBe(false);

        act(() => selection.current.toggleSelected(second));
        expect(pickedIn(selection)).toEqual(['A', 'B']);

        act(() => selection.current.toggleSelected(first));
        act(() => selection.current.toggleSelected(second));
        expect(selection.current.isSelecting).toBe(false);
    });

    it('turns the open package into the first picked one', () => {
        const selection = renderSelection();
        act(() => selection.current.handlePackageClick(first));
        act(() => selection.current.toggleSelected(first));
        expect(pickedIn(selection)).toEqual(['A']);
        expect(selection.current.isSelecting).toBe(true);
        expect(selection.current.isDetailsPanelOpen).toBe(false);
    });
});
