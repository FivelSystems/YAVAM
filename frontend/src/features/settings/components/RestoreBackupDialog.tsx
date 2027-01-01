import { RotateCcw } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToasts } from '../../../context/ToastContext';
import { hostApp } from '../../../services/host';
import { describeBackendError } from '../../../utils/passwordRules';

interface RestoreBackupDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export const RestoreBackupDialog = ({ isOpen, onClose }: RestoreBackupDialogProps) => {
    const { addToast } = useToasts();
    const restore = async () => {
        onClose();
        try {
            await hostApp().ImportSettings();
        } catch (error) {
            addToast(`The backup was not restored: ${describeBackendError(error)}`, 'error');
        }
    };
    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Restore a backup?"
            Icon={RotateCcw}
            tone="warning"
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button onClick={restore}>Choose a file…</Button>
                </>
            }
        >
            <div className="grid gap-4 text-sm text-soft">
                <p>Your settings, libraries, ratings and favourites are replaced with the ones in the backup. YAVAM then restarts.</p>
                <p className="text-muted">Your packages are not part of a backup and are not touched.</p>
            </div>
        </Modal>
    );
};
