import { useState } from 'react';
import { useLibraryContext } from '../../context/LibraryContext';
import { hostApp } from '../../services/host';
import { describeBackendError } from '../../utils/passwordRules';

interface SetupChoices {
    folder: string;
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
    const { addLibrary, setNeedsSetup } = useLibraryContext();
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const finish = async ({ folder, password }: SetupChoices) => {
        setIsSaving(true);
        setError('');
        try {
            if (password) await startServer(password);
            await hostApp().FinishSetup();
            // A new installation has no news to read about.
            await hostApp().SetLastSeenVersion(await hostApp().GetAppVersion());
        } catch (failure) {
            setError(describeBackendError(failure));
            setIsSaving(false);
            return;
        }
        if (folder) await addLibrary(folder);
        setNeedsSetup(false);
    };
    return { finish, error, isSaving };
};
