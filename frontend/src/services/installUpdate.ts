interface UpdaterApi {
    ApplyUpdate: (downloadUrl: string) => Promise<void>;
    RestartApp: () => Promise<void>;
}

type AddToast = (message: string, type?: 'success' | 'error') => void;

export const TOAST_VISIBLE_BEFORE_RESTART_MS = 1000;

/**
 * Installs an update and restarts the app. Resolves to false when the user has to
 * act: the update was not installed, or it was but the app could not restart itself.
 */
export async function installUpdateAndRestart(app: UpdaterApi, downloadUrl: string, addToast: AddToast): Promise<boolean> {
    try {
        await app.ApplyUpdate(downloadUrl);
    } catch (error) {
        console.error('Update failed:', error);
        addToast(`Update failed: ${error}`, 'error');
        return false;
    }

    addToast('Update installed! Restarting...', 'success');
    await new Promise(resolve => setTimeout(resolve, TOAST_VISIBLE_BEFORE_RESTART_MS));

    try {
        await app.RestartApp();
        return true;
    } catch (error) {
        console.error('Restart failed:', error);
        addToast('Update installed, but YAVAM could not restart. Close it and open it again.', 'error');
        return false;
    }
}
