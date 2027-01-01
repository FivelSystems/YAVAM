import { useState } from 'react';
import { Upload } from 'lucide-react';
import ConfirmationModal from '../../../components/common/ConfirmationModal';
import { Button } from '../../../components/ui/Button';
import { useToasts } from '../../../context/ToastContext';
import { describeBackendError } from '../../../utils/passwordRules';
import { ResetDialog } from '../components/ResetDialog';
import { SavedImagesSetting } from '../components/SavedImagesSetting';
import { SettingRow, SettingSection } from '../components/SettingRow';

type OpenDialog = 'restore' | 'reset' | null;

export const DataSection = () => {
    const { addToast } = useToasts();
    const [dialog, setDialog] = useState<OpenDialog>(null);
    const closeDialog = () => setDialog(null);

    const run = async (failure: string, action: (app: any) => Promise<void>) => {
        try {
            // @ts-ignore
            await action(window.go.main.App);
        } catch (error) {
            addToast(`${failure}: ${describeBackendError(error)}`, 'error');
        }
    };

    const saveBackup = () => run('The backup was not saved', async app => {
        const path = await app.ExportSettings();
        if (path) addToast(`Backup saved to ${path}`, 'success');
    });
    const restoreBackup = () => {
        closeDialog();
        return run('The backup was not restored', app => app.ImportSettings());
    };
    const openFolder = () => run('The folder could not be opened', app => app.OpenAppDataFolder());

    return (
        <>
            <SettingSection title="Your data">
                <SettingRow title="Backup" note="One file with your settings, libraries, ratings and favourites. Your packages are not in it." isWideOnPhones>
                    <Button variant="secondary" onClick={saveBackup}>Export…</Button>
                    <Button variant="secondary" onClick={() => setDialog('restore')}>Restore…</Button>
                </SettingRow>
                <SavedImagesSetting />
                <SettingRow title="App folder" note="Settings, database and log files.">
                    <Button variant="secondary" onClick={openFolder}>Open</Button>
                </SettingRow>
            </SettingSection>

            <SettingSection title="Start over">
                <SettingRow title="Reset YAVAM" note="Erases your settings, ratings and favourites. Your packages stay.">
                    <Button variant="danger" onClick={() => setDialog('reset')}>Reset…</Button>
                </SettingRow>
            </SettingSection>

            <ResetDialog isOpen={dialog === 'reset'} onClose={closeDialog} />
            <ConfirmationModal
                isOpen={dialog === 'restore'}
                onClose={closeDialog}
                onConfirm={restoreBackup}
                title="Restore a backup?"
                message="Your current settings, libraries, ratings and favourites are replaced with the ones in the backup. YAVAM then restarts."
                confirmText="Choose a file…"
                confirmStyle="warning"
                icon={Upload}
            />
        </>
    );
};
