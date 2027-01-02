import { useCallback, useEffect, useState } from 'react';
import { useToasts } from '../../context/ToastContext';
import { isHost, onHostEvent } from '../../services/host';
import { fetchOwnFileFolders, OwnFileFolder, readOwnFiles } from '../../services/ownFileFolders';
import { OWN_FILES_CHANGED } from '../../services/ownFiles';
import { describeBackendError } from '../../utils/passwordRules';

/** Where the user's own files are read, and how to change that. Empty on other devices. */
export const useOwnFileFolders = () => {
    const { addToast } = useToasts();
    const [folders, setFolders] = useState<OwnFileFolder[]>([]);

    const reload = useCallback(async () => {
        if (!isHost()) return;
        try {
            setFolders(await fetchOwnFileFolders());
        } catch (error) {
            console.error('Could not list the folders with own files:', error);
        }
    }, []);
    useEffect(() => {
        void reload();
        return onHostEvent(OWN_FILES_CHANGED, () => { void reload(); });
    }, [reload]);

    /** Resolves to whether it was saved. */
    const setRead = useCallback(async (folder: string, isRead: boolean) => {
        try {
            await readOwnFiles(folder, isRead);
            return true;
        } catch (error) {
            addToast(`That could not be saved: ${describeBackendError(error)}`, 'error');
            return false;
        } finally {
            await reload();
        }
    }, [addToast, reload]);

    return { folders, setFolders, setRead };
};
