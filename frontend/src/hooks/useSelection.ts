import { useState, useCallback, useRef } from 'react';
import { VarPackage } from '../types';

/** 'anchored': desktop right-click popover, positioned at (x, y).
 *  'sheet': mobile bottom sheet (long-press or the card's overflow button) â€” no position needed. */
export type SelectionTargetMode = 'anchored' | 'sheet';

export const useSelection = (filteredPkgs: VarPackage[], itemsPerPage: number, goToPage: (page: number) => void, currentPage: number) => {
    // Selection State
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [selectedPackage, setSelectedPackage] = useState<VarPackage | null>(null);
    const [isDetailsPanelOpen, setIsDetailsPanelOpen] = useState(false);
    const [contextMenu, setContextMenu] = useState<{ open: boolean, x: number, y: number, pkg: VarPackage | null, mode: SelectionTargetMode }>({ open: false, x: 0, y: 0, pkg: null, mode: 'anchored' });

    // Multi-select mode: plain clicks toggle membership instead of opening the
    // details panel, so a batch (e.g. obsolete copies) can be built and deleted
    // without holding Ctrl on every card (#multi-select).
    const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
    // Anchor for Shift-click ranges while in multi-select mode; kept separate
    // from `selectedPackage` so the details panel stays closed.
    const multiSelectAnchorRef = useRef<string | null>(null);

    const toggleMultiSelectMode = useCallback(() => {
        if (isMultiSelectMode) {
            setIsMultiSelectMode(false);
            setSelectedIds(new Set());
            setSelectedPackage(null);
            setIsDetailsPanelOpen(false);
            multiSelectAnchorRef.current = null;
        } else {
            setIsMultiSelectMode(true);
            // Entering keeps an existing selection but closes the details panel:
            // in this mode the grid, not the sidebar, is where selection happens.
            setIsDetailsPanelOpen(false);
            setSelectedPackage(null);
        }
    }, [isMultiSelectMode]);

    const toggleSelection = useCallback((pkg: VarPackage) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(pkg.filePath)) next.delete(pkg.filePath);
            else next.add(pkg.filePath);
            return next;
        });
        multiSelectAnchorRef.current = pkg.filePath;
    }, []);

    const selectRangeTo = useCallback((pkg: VarPackage) => {
        const anchorPath = multiSelectAnchorRef.current;
        const start = anchorPath ? filteredPkgs.findIndex(p => p.filePath === anchorPath) : -1;
        const end = filteredPkgs.findIndex(p => p.filePath === pkg.filePath);
        if (start === -1 || end === -1) {
            toggleSelection(pkg);
            return;
        }
        const [first, last] = start <= end ? [start, end] : [end, start];
        const range = filteredPkgs.slice(first, last + 1).map(p => p.filePath);
        setSelectedIds(prev => {
            const next = new Set(prev);
            range.forEach(id => next.add(id));
            return next;
        });
    }, [filteredPkgs, toggleSelection]);

    // Handle Click (Shift/Ctrl Logic)
    const handlePackageClick = useCallback((pkg: VarPackage, e?: React.MouseEvent) => {
        if (isMultiSelectMode) {
            if (e && e.shiftKey) selectRangeTo(pkg);
            else toggleSelection(pkg);
            return;
        }

        if (e && (e.ctrlKey || e.metaKey)) {
            // Multi-select toggle
            setSelectedIds(prev => {
                const newSet = new Set(prev);
                if (newSet.has(pkg.filePath)) newSet.delete(pkg.filePath);
                else newSet.add(pkg.filePath);
                return newSet;
            });
            // Update anchor
            setSelectedPackage(pkg);
            setIsDetailsPanelOpen(true);
        } else if (e && e.shiftKey && selectedPackage) {
            // Shift select (range)
            const start = filteredPkgs.findIndex(p => p.filePath === selectedPackage.filePath);
            const end = filteredPkgs.findIndex(p => p.filePath === pkg.filePath);
            if (start !== -1 && end !== -1) {
                const min = Math.min(start, end);
                const max = Math.max(start, end);
                const range = filteredPkgs.slice(min, max + 1).map(p => p.filePath);
                setSelectedIds(prev => {
                    const newSet = new Set(prev);
                    range.forEach(id => newSet.add(id));
                    return newSet;
                });
            }
            setSelectedPackage(pkg);
            setIsDetailsPanelOpen(true);
        } else {
            // Single select
            if (selectedPackage?.filePath === pkg.filePath && selectedIds.size === 1) {
                // Toggle off / Deselect
                setSelectedPackage(null);
                setSelectedIds(new Set());
                setIsDetailsPanelOpen(false);
            } else {
                setSelectedPackage(pkg);
                setSelectedIds(new Set([pkg.filePath]));
                setIsDetailsPanelOpen(true);
            }
        }
    }, [filteredPkgs, selectedPackage, selectedIds, currentPage, itemsPerPage, isMultiSelectMode, selectRangeTo, toggleSelection]);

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

    // Navigation Logic Helper
    const navigate = useCallback((direction: -1 | 1, add: boolean) => {
        if (!selectedPackage) return;

        const currentIndex = filteredPkgs.findIndex(p => p.filePath === selectedPackage.filePath);
        if (currentIndex === -1) return;

        const newIndex = currentIndex + direction;
        if (newIndex < 0 || newIndex >= filteredPkgs.length) return;

        const newPkg = filteredPkgs[newIndex];
        setSelectedPackage(newPkg);

        // Auto-switch page if needed
        const newPage = Math.floor(newIndex / itemsPerPage) + 1;
        if (newPage !== currentPage) {
            goToPage(newPage);
        }

        if (add) {
            setSelectedIds(prev => {
                const newSet = new Set(prev);
                newSet.add(newPkg.filePath);
                return newSet;
            });
        } else {
            setSelectedIds(new Set([newPkg.filePath]));
        }

        if (!isDetailsPanelOpen) setIsDetailsPanelOpen(true);
    }, [filteredPkgs, selectedPackage, itemsPerPage, currentPage, isDetailsPanelOpen, goToPage]);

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
        isMultiSelectMode, toggleMultiSelectMode, toggleSelection, selectRangeTo,
        handlePackageClick,
        handleContextMenu,
        handleLongPress,
        navigate,
        selectAllPage,
        clearSelection
    };
};
