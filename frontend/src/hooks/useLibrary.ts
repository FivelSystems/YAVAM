import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hostApp, isHost, onHostChange } from '../services/host';
import { fetchLibraries } from '../services/libraries';
import { Library } from '../types';
import { isInFolder, libraryName } from '../utils/libraryName';
import { isSamePath } from '../utils/normalizePath';
import { describeBackendError } from '../utils/passwordRules';
import { rememberActiveLibrary, resolveActiveLibrary } from './activeLibrary';
import { useShownTogether } from './useShownTogether';

const ADD_LIBRARY_FAILED_MESSAGE = "Couldn't add that folder. Check that it exists and that you can read it.";
const LIBRARIES_CHANGED_EVENT = 'libraries:changed';
const SIGNED_IN_EVENT = 'auth:login';

interface UseLibraryOptions {
    notifyError?: (message: string) => void;
}

const readRememberedPath = (): string => {
    const current = localStorage.getItem('activeLibraryPath');
    if (current) return current;
    const saved = localStorage.getItem('savedLibraries');
    const libraries: string[] = saved ? JSON.parse(saved) : [];
    return libraries[0] ?? '';
};

export const useLibrary = ({ notifyError }: UseLibraryOptions = {}) => {
    const [librarySettings, setLibrarySettings] = useState<Library[]>([]);
    const [rememberedPath, setRememberedPath] = useState(readRememberedPath);
    const [needsSetup, setNeedsSetup] = useState(false);
    const [hostLibrariesLoaded, setHostLibrariesLoaded] = useState(false);
    const [libraryLoadFailed, setLibraryLoadFailed] = useState(false);

    const libraries = useMemo(() => librarySettings.map(({ path }) => path), [librarySettings]);
    // A path remembered by this client is not used until the host has said which libraries exist: the host decides.
    const activeLibraryPath = hostLibrariesLoaded ? rememberedPath : '';
    const activeLibIndex = Math.max(0, libraries.findIndex(path => isSamePath(path, rememberedPath)));

    const latest = useRef({ librarySettings, rememberedPath });
    latest.current = { librarySettings, rememberedPath };
    const lastLoad = useRef(0);

    const showLibraries = useCallback((next: Library[], preferredPath = latest.current.rememberedPath) => {
        const paths = next.map(({ path }) => path);
        const active = resolveActiveLibrary(paths, preferredPath);
        latest.current = { librarySettings: next, rememberedPath: active.path };
        setLibrarySettings(next);
        setRememberedPath(active.path);
        rememberActiveLibrary(paths, active);
    }, []);

    const reloadHostLibraries = useCallback(async () => {
        const load = ++lastLoad.current;
        setLibraryLoadFailed(false);
        try {
            const host = await fetchLibraries();
            if (load !== lastLoad.current) return;
            // The setup wizard is desktop-only: FinishSetup() can only be called via Wails.
            setNeedsSetup(!host.setupDone);
            showLibraries(host.libraries);
            setHostLibrariesLoaded(true);
        } catch (error) {
            if (load !== lastLoad.current) return;
            console.error('Failed to load the library list from the host:', error);
            setLibraryLoadFailed(true);
        }
    }, [showLibraries]);

    useEffect(() => {
        const reload = () => { void reloadHostLibraries(); };
        reload();
        const stopListening = onHostChange([LIBRARIES_CHANGED_EVENT], reload);
        window.addEventListener(SIGNED_IN_EVENT, reload);
        return () => {
            stopListening();
            window.removeEventListener(SIGNED_IN_EVENT, reload);
        };
    }, [reloadHostLibraries]);

    const selectLibrary = useCallback((path: string) => {
        if (latest.current.librarySettings.some(library => library.path === path)) showLibraries(latest.current.librarySettings, path);
    }, [showLibraries]);

    /** Resolves to whether the folder is a library now. */
    const addLibrary = useCallback(async (path: string, label = ''): Promise<boolean> => {
        if (!path || !isHost()) return false;
        const known = latest.current.librarySettings.find(library => isSamePath(library.path, path));
        if (known) {
            selectLibrary(known.path);
            return true;
        }
        try {
            await hostApp().AddLibrary(path, label);
            const { libraries: next } = await fetchLibraries();
            lastLoad.current++;
            showLibraries(next, path);
            return true;
        } catch (error) {
            console.error('Failed to add library:', error);
            notifyError?.(ADD_LIBRARY_FAILED_MESSAGE);
            return false;
        }
    }, [notifyError, selectLibrary, showLibraries]);

    /** Shows a change at once and takes it back if the host refuses it. */
    const tryOnHost = useCallback(async (next: Library[], change: () => Promise<unknown>) => {
        showLibraries(next);
        try {
            await change();
            return true;
        } catch (error) {
            notifyError?.(`The change was not saved: ${describeBackendError(error)}`);
            await reloadHostLibraries();
            return false;
        }
    }, [notifyError, reloadHostLibraries, showLibraries]);

    const changeLibrary = useCallback((path: string, patch: Partial<Library>) => {
        const current = latest.current.librarySettings;
        const changed = current.find(library => library.path === path);
        if (!changed) return Promise.resolve(false);
        const next = { ...changed, ...patch };
        return tryOnHost(current.map(library => (library === changed ? next : library)), () => hostApp().UpdateLibrary(next));
    }, [tryOnHost]);

    const removeLibrary = useCallback((path: string) => tryOnHost(
        latest.current.librarySettings.filter(library => library.path !== path),
        () => hostApp().RemoveConfiguredLibrary(path),
    ), [tryOnHost]);

    const reorderLibraries = useCallback((order: string[]) => tryOnHost(
        order.flatMap(path => latest.current.librarySettings.find(library => library.path === path) ?? []),
        () => hostApp().ReorderConfiguredLibraries(order),
    ), [tryOnHost]);

    /** Reads the list again after a library got another folder, and stays with it if it is the open one. */
    const followLibrary = useCallback(async (from: string, to: string) => {
        const wasOpen = isSamePath(latest.current.rememberedPath, from);
        const { libraries: next } = await fetchLibraries();
        lastLoad.current++;
        const moved = next.find(library => isSamePath(library.path, to));
        showLibraries(next, wasOpen && moved ? moved.path : undefined);
    }, [showLibraries]);

    /** Makes the library read another folder. Rejects with the host's reason. */
    const moveLibrary = useCallback(async (from: string, to: string) => {
        await hostApp().MoveLibrary(from, to);
        await followLibrary(from, to);
    }, [followLibrary]);

    const nameOf = useCallback((path: string) =>
        librarySettings.find(library => isSamePath(library.path, path))?.label || libraryName(path), [librarySettings]);

    /** The library a file belongs to; with one library inside another, the inner one. */
    const libraryOf = useCallback((filePath: string) => libraries
        .filter(path => isInFolder(filePath, path))
        .reduce((longest, path) => (path.length > longest.length ? path : longest), ''), [libraries]);

    const shownTogether = useShownTogether({ librarySettings, activeLibraryPath, selectLibrary });

    return {
        libraries,
        librarySettings,
        activeLibraryPath,
        activeLibIndex,
        needsSetup, setNeedsSetup,
        hostLibrariesLoaded,
        libraryLoadFailed,
        reloadHostLibraries,
        selectLibrary,
        addLibrary,
        changeLibrary,
        removeLibrary,
        reorderLibraries,
        moveLibrary,
        followLibrary,
        nameOf,
        libraryOf,
        ...shownTogether,
    };
};
