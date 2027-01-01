import React, { createContext, useContext, useEffect } from 'react';
import { usePackages } from '../hooks/usePackages';
import { useLibraryContext } from './LibraryContext';
import { useKeybindSubscription } from './KeybindContext';
import { VarPackage, ScanStages } from '../types';
import { ScanSlots } from '../utils/slotLedger';

interface PackageContextType {
    packages: VarPackage[];
    /** The library `packages` was loaded for; differs from the active library while a switch is loading. */
    loadedLibraryPath: string;
    setPackages: React.Dispatch<React.SetStateAction<VarPackage[]>>;
    filteredPkgs: VarPackage[];
    setFilteredPkgs: (pkgs: VarPackage[]) => void;
    availableTags: string[];
    setAvailableTags: (tags: string[]) => void;
    loading: boolean;
    setLoading: (loading: boolean) => void;
    scanError: string | null;

    /** Whether the grid is held, placed or live relative to the running scan. */
    scanSlots: ScanSlots;

    /** Per-phase progress for the stacked progress bar. */
    scanStages: ScanStages;
    setScanStages: (stages: ScanStages) => void;

    /** Legacy alias (scanning phase only) — kept for any component still reading scanProgress. */
    scanProgress: { current: number; total: number };

    scanPackages: () => Promise<void>;
    cancelScan: (options?: { resetLoading?: boolean }) => Promise<void>;

    /** Bumps the given paths to the front of the Hard Pass queue. */
    prioritizePackages: (paths: string[]) => void;
    /** Bumps a single package to the front of the Hard Pass queue. */
    prioritizePackage: (path: string) => void;

    creatorStatus: Record<string, 'normal' | 'warning' | 'error'>;
    typeStatus: Record<string, 'normal' | 'warning' | 'error'>;
    isCancelling: boolean;
}

const PackageContext = createContext<PackageContextType | undefined>(undefined);

export const PackageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { activeLibraryPath } = useLibraryContext();
    const packageLogic = usePackages(activeLibraryPath);

    // Keybind: Refresh
    useKeybindSubscription('refresh', () => {
        if (!packageLogic.loading) {
            packageLogic.scanPackages();
        }
    }, [packageLogic.scanPackages, packageLogic.loading]);

    // Auto-scan when library changes
    useEffect(() => {
        packageLogic.scanPackages();
    }, [activeLibraryPath]);

    return (
        <PackageContext.Provider value={packageLogic}>
            {children}
        </PackageContext.Provider>
    );
};

export const usePackageContext = () => {
    const context = useContext(PackageContext);
    if (!context) throw new Error('usePackageContext must be used within PackageProvider');
    return context;
};
