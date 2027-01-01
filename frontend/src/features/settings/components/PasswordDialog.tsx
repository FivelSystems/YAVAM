import { FormEvent, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import { useToasts } from '../../../context/ToastContext';
import { describeBackendError, validateAdminPassword } from '../../../utils/passwordRules';

const FORM_ID = 'password-form';

interface PasswordDialogProps {
    isOpen: boolean;
    onClose: () => void;
}

export const PasswordDialog = ({ isOpen, onClose }: PasswordDialogProps) => {
    const { addToast } = useToasts();
    const [password, setPassword] = useState('');
    const [repeated, setRepeated] = useState('');
    const [backendError, setBackendError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const ruleError = password ? validateAdminPassword(password) : null;
    const canSave = Boolean(password) && !ruleError && password === repeated;

    const close = () => {
        setPassword('');
        setRepeated('');
        setBackendError('');
        onClose();
    };

    const save = async (event: FormEvent) => {
        event.preventDefault();
        if (!canSave) return;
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
            title="Change the password"
            footer={
                <>
                    <Button variant="secondary" onClick={close}>Cancel</Button>
                    <Button type="submit" form={FORM_ID} disabled={!canSave} loading={isSaving}>Change password</Button>
                </>
            }
        >
            <form id={FORM_ID} onSubmit={save} className="grid gap-4">
                <Input aria-label="New password" placeholder="New password" type="password" autoComplete="new-password" autoFocus value={password} onChange={event => { setPassword(event.target.value); setBackendError(''); }} error={ruleError ?? (backendError || undefined)} />
                <Input aria-label="Repeat the password" placeholder="Repeat the password" type="password" autoComplete="new-password" value={repeated} onChange={event => setRepeated(event.target.value)} error={repeated && repeated !== password ? 'The passwords are different.' : undefined} />
            </form>
        </Modal>
    );
};
