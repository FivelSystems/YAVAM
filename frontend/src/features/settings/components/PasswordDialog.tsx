import { FormEvent, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { useToasts } from '../../../context/ToastContext';
import { describeBackendError } from '../../../utils/passwordRules';
import { NewPasswordFields } from './NewPasswordFields';

const FORM_ID = 'password-form';

interface PasswordDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export const PasswordDialog = ({ isOpen, onClose }: PasswordDialogProps) => {
    const { addToast } = useToasts();
    const [password, setPassword] = useState('');
    const [backendError, setBackendError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const close = () => {
        setPassword('');
        setBackendError('');
        onClose();
    };

    const save = async (event: FormEvent) => {
        event.preventDefault();
        if (!password) return;
        setIsSaving(true);
        setBackendError('');
        try {
            // @ts-ignore
            await window.go.main.App.UpdatePassword(password);
            addToast('Password changed', 'success');
            close();
        } catch (error) {
            setBackendError(describeBackendError(error));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={close}
            isPersistent
            showCloseButton={!isSaving}
            title="Change the password" Icon={KeyRound}
            footer={
                <>
                    <Button variant="secondary" onClick={close} disabled={isSaving}>Cancel</Button>
                    <Button type="submit" form={FORM_ID} disabled={!password} loading={isSaving}>Change password</Button>
                </>
            }
        >
            <form id={FORM_ID} onSubmit={save} className="grid gap-4">
                <NewPasswordFields hostError={backendError} onChange={next => { setPassword(next); setBackendError(''); }} />
            </form>
        </Modal>
    );
};
