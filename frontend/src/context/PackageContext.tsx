import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { useBackgroundScans } from '../hooks/useBackgroundScans';
import { useLibraryAccess } from '../hooks/useLibraryAccess';
import { useOtherLibraries } from '../hooks/useOtherLibraries';
import { usePackages } from '../hooks/usePackages';
import { useListUpkeep } from '../hooks/useListUpkeep';
import { useTakenDown } from '../hooks/useTakenDown';
import { useUsage } from '../hooks/useUsage';
import { idOf } from '../services/takenDown';
import { familyOf } from '../services/usage';
import { VarPackage } from '../types';
import { useLibraryContext } from './LibraryContext';
import { useKeybindSubscription } from './KeybindContext';

interface PackageContextType extends ReturnType<typeof usePackages>, Omit<ReturnType<typeof useUsage>, 'ownFamilies'>, Omit<ReturnType<typeof useTakenDown>, 'takenDown'>, Omit<ReturnType<typeof useBackgroundScans>, 'scanInBackground' | 'stopBackgroundScan'> {
    /** Everything on screen: the open library and those shown together with it. */
    packages: VarPackage[];
    /** The open library alone. */
    libraryPackages: VarPackage[];
    /** Scans the open library and the ones shown together with it. */
    refresh: () => void;
    /** Scans one library, whether it is open or not. */
    scanLibrary: (path: string) => void;
    stopScanOf: (path: string) => void;
}

const PackageContext = createContext<PackageContextType | undefined>(undefined);

export const PackageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { librarySettings, activeLibraryPath, shownLibraries, isMixed, nameOf, libraryOf, reloadHostLibraries } = useLibraryContext();
    const { canEdit, isLocked } = useLibraryAccess();
    const readablePath = isLocked(activeLibraryPath) ? '' : activeLibraryPath;
    const canScan = canEdit(activeLibraryPath);
    const open = usePackages(readablePath, { canScan });
    const { loading, scanPackages, cancelScan, setPackages: setOpenPackages } = open;

    const otherPaths = useMemo(() => shownLibraries.filter(path => path !== activeLibraryPath), [shownLibraries, activeLibraryPath]);
    const { otherPackages, updateOtherPackages, reloadOtherLibrary } = useOtherLibraries(otherPaths);
    const { scanInBackground, stopBackgroundScan, ...backgroundScans } = useBackgroundScans(loading, reloadOtherLibrary);

    const { ownFamilies, ...usage } = useUsage(librarySettings);
    const { takenDown, ...takenDownState } = useTakenDown(librarySettings);
    /** Keeps the same object for an unchanged package, so its card is not drawn again. */
    const described = useRef(new WeakMap<VarPackage, VarPackage>());
    const packages = useMemo(() => {
        const describe = (pkg: VarPackage) => {
            const libraryName = isMixed ? nameOf(libraryOf(pkg.filePath)) : undefined;
            const isUsedByOwnFiles = ownFamilies.has(familyOf(pkg));
            const gone = pkg.isCorrupt ? undefined : takenDown[idOf(pkg)];
            if (!libraryName && !isUsedByOwnFiles && !gone) return pkg;
            const known = described.current.get(pkg);
            if (known && known.libraryName === libraryName && known.isUsedByOwnFiles === isUsedByOwnFiles && known.takenDown === gone) return known;
            const next = { ...pkg, libraryName, isUsedByOwnFiles, takenDown: gone };
            described.current.set(pkg, next);
            return next;
        };
        if (!isMixed) return ownFamilies.size > 0 || Object.keys(takenDown).length > 0 ? open.packages.map(describe) : open.packages;
        // A library inside another one is listed by both.
        const ownPaths = new Set(open.packages.map(pkg => pkg.filePath));
        return [...open.packages, ...otherPackages.filter(pkg => !ownPaths.has(pkg.filePath))].map(describe);
    }, [open.packages, otherPackages, isMixed, nameOf, libraryOf, ownFamilies, takenDown]);

    const setPackages = useCallback((update: React.SetStateAction<VarPackage[]>) => {
        setOpenPackages(update);
        updateOtherPackages(update);
    }, [setOpenPackages, updateOtherPackages]);

    const refresh = useCallback(() => {
        void scanPackages('requested');
        scanInBackground(otherPaths.filter(canEdit));
    }, [scanPackages, scanInBackground, otherPaths, canEdit]);

    const scanLibrary = useCallback((path: string) => {
        if (path === activeLibraryPath) void scanPackages('requested');
        else scanInBackground([path]);
    }, [activeLibraryPath, scanPackages, scanInBackground]);

    const stopScanOf = useCallback((path: string) => {
        if (path === activeLibraryPath) void cancelScan();
        else stopBackgroundScan(path);
    }, [activeLibraryPath, cancelScan, stopBackgroundScan]);

    useListUpkeep(() => {
        void reloadHostLibraries();
        if (open.scanError) void scanPackages('opened');
        else void open.reloadList();
    });

    useKeybindSubscription('refresh', () => {
        if (!loading && canScan) refresh();
    }, [refresh, loading, canScan]);

    // Right after signing in, a device can learn what it may do later than which library is open.
    useEffect(() => {
        void scanPackages('opened');
    }, [readablePath, canScan]);

    return (
        <PackageContext.Provider value={{ ...open, ...backgroundScans, ...usage, ...takenDownState, packages, libraryPackages: open.packages, setPackages, refresh, scanLibrary, stopScanOf }}>
            {children}
        </PackageContext.Provider>
    );
};

export const usePackageContext = () => {
    const context = useContext(PackageContext);
    if (!context) throw new Error('usePackageContext must be used within PackageProvider');
    return context;
};
