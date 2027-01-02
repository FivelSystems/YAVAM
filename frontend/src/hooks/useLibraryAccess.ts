import { useMemo } from 'react';
import { useLibraryContext } from '../context/LibraryContext';
import { useAuth } from '../features/auth/AuthContext';
import { isHost } from '../services/host';
import { isSamePath } from '../utils/normalizePath';

/**
 * What this device may do with each library. It only decides what the interface offers; the web server
 * checks every request itself.
 */
export const useLibraryAccess = () => {
    const { librarySettings } = useLibraryContext();
    const { isAuthenticated } = useAuth();
    return useMemo(() => {
        const settingsOf = (path: string) => librarySettings.find(library => isSamePath(library.path, path));
        const isAllowed = (path: string, permission: 'canEdit' | 'canDownload' | 'canDownloadMany') =>
            isHost() || (isAuthenticated && Boolean(settingsOf(path)?.[permission]));
        const isPaused = (path: string) => Boolean(settingsOf(path)?.pause);
        return {
            canEdit: (path: string) => isAllowed(path, 'canEdit'),
            /** The game would not load what is added there. */
            isPaused,
            canAdd: (path: string) => isAllowed(path, 'canEdit') && !isPaused(path),
            canDownload: (path: string) => isAllowed(path, 'canDownload'),
            canDownloadMany: (path: string) => isAllowed(path, 'canDownload') && isAllowed(path, 'canDownloadMany'),
            /** The library has to be unlocked on this device first. */
            isLocked: (path: string) => !isHost() && settingsOf(path)?.isOpen === false,
            needsOwnPassword: (path: string) => Boolean(settingsOf(path)?.hasPassword),
        };
    }, [librarySettings, isAuthenticated]);
};
