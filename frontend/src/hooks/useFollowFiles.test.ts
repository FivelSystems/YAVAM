import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { VarPackage } from '../types';
import { useFollowFiles } from './useFollowFiles';

const pkg = (filePath: string) => ({ filePath }) as VarPackage;

const follow = (packages: VarPackage[], selected: string[], isComplete = true) => {
    const setters = { setSelectedIds: vi.fn(), setSelectedPackage: vi.fn(), setIsDetailsPanelOpen: vi.fn() };
    renderHook(() => useFollowFiles({ packages, isComplete, selectedIds: new Set(selected), selectedPackage: pkg(selected[0]), ...setters }));
    return setters;
};

describe('useFollowFiles', () => {
    it('stays on a package whose file was disabled or enabled', () => {
        const { setSelectedIds, setSelectedPackage } = follow([pkg('C:/a.var.disabled'), pkg('C:/b.var')], ['C:/a.var', 'C:/b.var.disabled']);
        expect(setSelectedIds).toHaveBeenCalledWith(new Set(['C:/a.var.disabled', 'C:/b.var']));
        expect(setSelectedPackage).toHaveBeenCalledWith(pkg('C:/a.var.disabled'));
    });

    it('lets go of deleted files and closes their details', () => {
        const { setSelectedIds, setSelectedPackage, setIsDetailsPanelOpen } = follow([pkg('C:/b.var')], ['C:/a.var', 'C:/b.var']);
        expect(setSelectedIds).toHaveBeenCalledWith(new Set(['C:/b.var']));
        expect(setSelectedPackage).toHaveBeenCalledWith(null);
        expect(setIsDetailsPanelOpen).toHaveBeenCalledWith(false);
    });

    it('keeps everything while the list is still loading', () => {
        const { setSelectedIds, setSelectedPackage } = follow([], ['C:/a.var'], false);
        expect(setSelectedIds).not.toHaveBeenCalled();
        expect(setSelectedPackage).not.toHaveBeenCalled();
    });
});
