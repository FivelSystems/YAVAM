import React, { createContext, useContext } from 'react';
import { useSelection, SelectionTargetMode } from '../hooks/useSelection';
import { useFollowFiles } from '../hooks/useFollowFiles';
import { useFilterContext } from './FilterContext';
import { usePackageContext } from './PackageContext';
import { VarPackage } from '../types';
import { useLibraryKeybind } from './ScreenContext';

interface SelectionContextType {
    selectedIds: Set<string>;
    setSelectedIds: React.Dispatch<React.SetStateAction<Set<string>>>;
    selectedPackage: VarPackage | null;
    setSelectedPackage: React.Dispatch<React.SetStateAction<VarPackage | null>>;
    isDetailsPanelOpen: boolean;
    setIsDetailsPanelOpen: (v: boolean) => void;
    contextMenu: { open: boolean; x: number; y: number; pkg: VarPackage | null; mode: SelectionTargetMode };
    setContextMenu: (v: any) => void;
    openPackage: (pkg: VarPackage) => void;
    handlePackageClick: (pkg: VarPackage, e?: React.MouseEvent) => void;
    isSelecting: boolean;
    toggleSelected: (pkg: VarPackage) => void;
    handleContextMenu: (e: React.MouseEvent, pkg: VarPackage) => void;
    handleLongPress: (pkg: VarPackage) => void;
    navigate: (direction: -1 | 1, add: boolean) => void;
    selectAllPage: () => number;
    clearSelection: () => void;
}

const SelectionContext = createContext<SelectionContextType | undefined>(undefined);

export const SelectionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { filteredPkgs, itemsPerPage, goToPage, currentPage } = useFilterContext();
    const { packages, loading } = usePackageContext();
    const selectionLogic = useSelection(filteredPkgs, itemsPerPage, goToPage, currentPage);
    useFollowFiles({ packages, isComplete: !loading && packages.length > 0, ...selectionLogic });

    // Keybinds

    useLibraryKeybind('select_all', (e) => {
        e.preventDefault();
        selectionLogic.selectAllPage();
    }, [selectionLogic]);

    useLibraryKeybind('clear_selection', (e) => {
        // Only if not in input
        if (selectionLogic.selectedIds.size > 0) {
            selectionLogic.clearSelection();
            e.preventDefault();
        }
    }, [selectionLogic]);

    useLibraryKeybind('select_next', (e) => { e.preventDefault(); selectionLogic.navigate(1, false); }, [selectionLogic]);
    useLibraryKeybind('select_prev', (e) => { e.preventDefault(); selectionLogic.navigate(-1, false); }, [selectionLogic]);
    useLibraryKeybind('select_next_add', (e) => { e.preventDefault(); selectionLogic.navigate(1, true); }, [selectionLogic]);
    useLibraryKeybind('select_prev_add', (e) => { e.preventDefault(); selectionLogic.navigate(-1, true); }, [selectionLogic]);

    useLibraryKeybind('prev_page', (e) => {
        e.preventDefault();
        if (currentPage > 1) goToPage(currentPage - 1);
    }, [currentPage, goToPage]);

    useLibraryKeybind('next_page', (e) => {
        e.preventDefault();
        const maxPage = Math.ceil(filteredPkgs.length / itemsPerPage);
        if (currentPage < maxPage) goToPage(currentPage + 1);
    }, [currentPage, filteredPkgs.length, itemsPerPage, goToPage]);

    return (
        <SelectionContext.Provider value={selectionLogic}>
            {children}
        </SelectionContext.Provider>
    );
};

export const useSelectionContext = () => {
    const context = useContext(SelectionContext);
    if (!context) throw new Error("useSelectionContext must be used within SelectionProvider");
    return context;
};
