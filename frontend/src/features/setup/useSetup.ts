import { useState } from 'react';
import { readOwnFiles } from '../../services/ownFileFolders';
import { FolderChoice, useAddFolder } from '../library-manager/dialogs/useFolderChoice';
import { useLibraryContext } from '../../context/LibraryContext';
import { hostApp } from '../../services/host';
import { describeBackendError } from '../../utils/passwordRules';

interface SetupChoices {
    /** Absent if setup was skipped. */
    choice?: FolderChoice;
    /** Empty to leave the web server off. */
    password: string;
}

const isAlreadyRunning = (error: unknown) => describeBackendError(error).includes('already running');

const startServer = async (password: string) => {
    await hostApp().SetPassword(password);
    await hostApp().SetServerEnabled(true);
    try {
        await hostApp().StartServer();
    } catch (error) {
        if (!isAlreadyRunning(error)) throw error;
    }
};

/** Saves what was chosen at the first start. If anything fails, setup stays open and says why. */
export const useSetup = () => {
    const { setNeedsSetup } = useLibraryContext();
    const addFolder = useAddFolder();
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const finish = async ({ choice, password }: SetupChoices) => {
        setIsSaving(true);
        setError('');
        try {
            if (password) await startServer(password);
            if (choice?.isOnlyRead) await readOwnFiles(choice.folder, true);
            await hostApp().FinishSetup();
            // A new installation has no news to read about.
            await hostApp().SetLastSeenVersion(await hostApp().GetAppVersion());
        } catch (failure) {
            setError(describeBackendError(failure));
            setIsSaving(false);
            return;
        }
        if (choice?.folder && !choice.isOnlyRead) await addFolder(choice);
        setNeedsSetup(false);
    };
    return { finish, error, isSaving };
};
