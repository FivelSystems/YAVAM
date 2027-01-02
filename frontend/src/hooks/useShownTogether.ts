import { useCallback, useMemo, useState } from 'react';
import { Library } from '../types';

const STORAGE_KEY = 'librariesShownToo';

const readPaths = (): string[] => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
};

interface ShownTogetherOptions {
    librarySettings: Library[];
    activeLibraryPath: string;
    selectLibrary: (path: string) => void;
}

/**
 * Lets this device see several libraries in one grid. It is only a way of looking: one of them stays
 * the open library, and each keeps its folder, its permissions and its own cleanup.
 */
export const useShownTogether = ({ librarySettings, activeLibraryPath, selectLibrary }: ShownTogetherOptions) => {
    const [ticked, setTicked] = useState(readPaths);

    const tick = useCallback((paths: string[]) => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(paths));
        setTicked(paths);
    }, []);

    const openPaths = useMemo(() => librarySettings.filter(({ isOpen }) => isOpen !== false).map(({ path }) => path), [librarySettings]);
    const shownLibraries = useMemo(
        () => openPaths.filter(path => path === activeLibraryPath || ticked.includes(path)),
        [openPaths, activeLibraryPath, ticked],
    );

    const openLibrary = useCallback((path: string) => {
        tick([]);
        selectLibrary(path);
    }, [selectLibrary, tick]);

    const showAll = useCallback(() => tick(openPaths), [openPaths, tick]);

    /** The last one stays, so there is always something to look at. */
    const toggleShown = useCallback((path: string) => {
        if (!shownLibraries.includes(path)) return tick([...shownLibraries, path]);
        const rest = shownLibraries.filter(shown => shown !== path);
        if (rest.length === 0) return;
        tick(rest);
        if (path === activeLibraryPath) selectLibrary(rest[0]);
    }, [activeLibraryPath, selectLibrary, shownLibraries, tick]);

    return {
        shownLibraries,
        /** More than one library is on screen. */
        isMixed: shownLibraries.length > 1,
        openLibrary,
        showAll,
        toggleShown,
    };
};
