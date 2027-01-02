import { useCallback, useMemo, useState } from 'react';
import { VarPackage } from '../types';
import { useListSelection } from './useListSelection';

/** 'anchored': desktop right-click popover, positioned at (x, y).
 *  'sheet': mobile bottom sheet (long-press or the card's overflow button) â€” no position needed. */
export type SelectionTargetMode = 'anchored' | 'sheet';

export const useSelection = (filteredPkgs: VarPackage[], itemsPerPage: number, goToPage: (page: number) => void, currentPage: number) => {
    // Selection State
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [selectedPackage, setSelectedPackage] = useState<VarPackage | null>(null);
    const [isDetailsPanelOpen, setIsDetailsPanelOpen] = useState(false);
    const [contextMenu, setContextMenu] = useState<{ open: boolean, x: number, y: number, pkg: VarPackage | null, mode: SelectionTargetMode }>({ open: false, x: 0, y: 0, pkg: null, mode: 'anchored' });

    /** Opens one package. The details, the mark in the grid and the shortcuts all follow it. */
    const openPackage = useCallback((pkg: VarPackage) => {
        setSelectedPackage(pkg);
        setSelectedIds(new Set([pkg.filePath]));
        setIsDetailsPanelOpen(true);
    }, []);

    const ids = useMemo(() => filteredPkgs.map(({ filePath }) => filePath), [filteredPkgs]);
    const setOpenId = useCallback((id: string | null) => {
        setSelectedPackage(filteredPkgs.find(({ filePath }) => filePath === id) ?? null);
        setIsDetailsPanelOpen(id !== null);
    }, [filteredPkgs]);
    const { isSelecting, click, toggle, step } = useListSelection({ ids, openId: selectedPackage?.filePath ?? null, setOpenId, selectedIds, setSelectedIds });

    const handlePackageClick = useCallback((pkg: VarPackage, e?: React.MouseEvent) => click(pkg.filePath, e), [click]);
    const toggleSelected = useCallback((pkg: VarPackage) => toggle(pkg.filePath), [toggle]);

    // Handle Context Menu
    const handleContextMenu = useCallback((e: React.MouseEvent, pkg: VarPackage) => {
        e.preventDefault();
        // If pkg is NOT in selectedIds, select it (exclusive)
        if (!selectedIds.has(pkg.filePath)) {
            setSelectedPackage(pkg);
            setSelectedIds(new Set([pkg.filePath]));
        }
        setContextMenu({
            open: true,
            x: e.clientX,
            y: e.clientY,
            pkg: pkg,
            mode: 'anchored'
        });
    }, [selectedIds]);

    // Handle Long-press / overflow-button â€” mobile's only entry point to
    // package actions (no right-click equivalent on touch), so it opens the
    // same sheet regardless of which of the two triggered it.
    const handleLongPress = useCallback((pkg: VarPackage) => {
        if (!selectedIds.has(pkg.filePath)) {
            setSelectedPackage(pkg);
            setSelectedIds(new Set([pkg.filePath]));
        }
        setContextMenu({
            open: true,
            x: 0,
            y: 0,
            pkg: pkg,
            mode: 'sheet'
        });
    }, [selectedIds]);

    const navigate = useCallback((direction: -1 | 1, adds: boolean) => {
        const index = step(direction, adds);
        if (index === null) return;
        const page = Math.floor(index / itemsPerPage) + 1;
        if (page !== currentPage) goToPage(page);
    }, [step, itemsPerPage, currentPage, goToPage]);

    const selectAllPage = useCallback(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        const pagePkgs = filteredPkgs.slice(startIndex, endIndex);
        const pageIds = new Set(pagePkgs.map(p => p.filePath));
        setSelectedIds(pageIds);
        return pageIds.size;
    }, [currentPage, itemsPerPage, filteredPkgs]);

    const clearSelection = useCallback(() => {
        setSelectedIds(new Set());
        setSelectedPackage(null);
        setIsDetailsPanelOpen(false);
        setContextMenu({ open: false, x: 0, y: 0, pkg: null, mode: 'anchored' });
    }, []);

    return {
        selectedIds, setSelectedIds,
        selectedPackage, setSelectedPackage,
        isDetailsPanelOpen, setIsDetailsPanelOpen,
        contextMenu, setContextMenu,
        openPackage,
        handlePackageClick,
        isSelecting,
        toggleSelected,
        handleContextMenu,
        handleLongPress,
        navigate,
        selectAllPage,
        clearSelection
    };
};
