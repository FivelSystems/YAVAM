import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import { describeBackendError } from '../../../utils/passwordRules';
import { SettingError } from './SettingRow';

const CONFIRMATION_WORD = 'reset';

interface ResetDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export const ResetDialog = ({ isOpen, onClose }: ResetDialogProps) => {
    const [typed, setTyped] = useState('');
    const [error, setError] = useState('');
    const [isResetting, setIsResetting] = useState(false);

    const close = () => {
        setTyped('');
        setError('');
        onClose();
    };

    const reset = async () => {
        setIsResetting(true);
        setError('');
        try {
            // @ts-ignore
            const app = window.go.main.App;
            await app.ClearAppData();
            await app.RestartApp();
        } catch (failure) {
            setError(`Nothing was erased: ${describeBackendError(failure)}`);
            setIsResetting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={close}
            title="Start over?"
            footer={
                <>
                    <Button variant="secondary" onClick={close}>Cancel</Button>
                    <Button variant="dangerFill" onClick={reset} loading={isResetting} disabled={typed.trim().toLowerCase() !== CONFIRMATION_WORD}>Erase and restart</Button>
                </>
            }
        >
            <div className="grid gap-4 text-sm text-soft">
                <p><b className="block text-content">Erased for good</b>Ratings, favourites and notes, your list of libraries, settings and shortcuts, the password, paired devices and saved images.</p>
                <p><b className="block text-content">Kept</b>All your packages and everything else in your library folders. Theme and view choices of each device stay too.</p>
                <p>Save a backup first if you may want any of this again, and keep it outside the app folder: that folder is erased too.</p>
                <label className="grid gap-2">
                    <span>Type <b className="text-content">{CONFIRMATION_WORD}</b> to confirm.</span>
                    <Input value={typed} onChange={event => setTyped(event.target.value)} autoComplete="off" spellCheck={false} />
                </label>
                {error && <SettingError>{error}</SettingError>}
            </div>
        </Modal>
    );
};
