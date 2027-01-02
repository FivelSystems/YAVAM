import React, { createContext, useContext } from 'react';
import { useSelection, SelectionTargetMode } from '../hooks/useSelection';
import { useFollowFiles } from '../hooks/useFollowFiles';
import { useFilterContext } from './FilterContext';
import { usePackageContext } from './PackageContext';
import { VarPackage } from '../types';
import { useListKeybinds } from '../hooks/useListKeybinds';
import { lastPage } from '../utils/pagination';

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

    useListKeybinds('library', {
        navigate: selectionLogic.navigate,
        selectPage: selectionLogic.selectAllPage,
        clearSelection: selectionLogic.clearSelection,
        hasSelection: selectionLogic.selectedIds.size > 0,
        page: currentPage,
        lastPage: lastPage(filteredPkgs.length, itemsPerPage),
        goToPage,
    });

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
