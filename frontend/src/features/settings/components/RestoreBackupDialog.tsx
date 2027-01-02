import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToasts } from '../../../context/ToastContext';
import { useNativeWindow } from '../../../hooks/useNativeWindow';
import { hostApp } from '../../../services/host';
import { describeBackendError } from '../../../utils/passwordRules';

interface RestoreBackupDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export const RestoreBackupDialog = ({ isOpen, onClose }: RestoreBackupDialogProps) => {
    const { addToast } = useToasts();
    const { during, shield } = useNativeWindow('file');
    const [isRestoring, setIsRestoring] = useState(false);
    const restore = async () => {
        setIsRestoring(true);
        try {
            await during(() => hostApp().ImportSettings());
        } catch (error) {
            addToast(`The backup was not restored: ${describeBackendError(error)}`, 'error');
        }
        setIsRestoring(false);
        onClose();
    };
    return (
        <>
            {shield}
            <Modal
                isOpen={isOpen}
                onClose={onClose}
                isPersistent={isRestoring}
                showCloseButton={!isRestoring}
                title="Restore a backup?"
                Icon={RotateCcw}
                tone="warning"
                footer={
                    <>
                        <Button variant="secondary" onClick={onClose} disabled={isRestoring}>Cancel</Button>
                        <Button onClick={restore} loading={isRestoring}>Choose a file…</Button>
                    </>
                }
            >
                <div className="grid gap-4 text-sm text-soft">
                    <p>Your settings, libraries, ratings and favourites are replaced with the ones in the backup. YAVAM then restarts.</p>
                    <p className="text-muted">Your packages are not part of a backup and are not touched.</p>
                </div>
            </Modal>
        </>
    );
};
