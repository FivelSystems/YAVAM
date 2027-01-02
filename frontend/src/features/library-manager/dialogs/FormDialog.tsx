import { FormEvent, ReactNode, useId, useState } from 'react';
import { LucideIcon } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { describeBackendError } from '../../../utils/passwordRules';
import { SettingError } from '../../settings/components/SettingRow';

interface FormDialogProps {
    title: string;
    Icon: LucideIcon;
    confirmLabel: string;
    cancelLabel?: string;
    isReady?: boolean;
    isDangerous?: boolean;
    /** Only its buttons close it, so that a stray click never loses what was typed or picked. */
    isPersistent?: boolean;
    /** Runs when confirmed. If it throws, the dialog stays open and says why. */
    onConfirm: () => Promise<void>;
    onClose: () => void;
    children: ReactNode;
}

/** A small window that asks something, does one thing and reports a failure in place. */
export const FormDialog = ({ title, Icon, confirmLabel, cancelLabel = 'Cancel', isReady = true, isDangerous = false, isPersistent = false, onConfirm, onClose, children }: FormDialogProps) => {
    const formId = useId();
    const [error, setError] = useState('');
    const [isBusy, setIsBusy] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!isReady || isBusy) return;
        setIsBusy(true);
        setError('');
        try {
            await onConfirm();
        } catch (failure) {
            const reason = describeBackendError(failure);
            setError(`${reason.charAt(0).toUpperCase()}${reason.slice(1)}${/[.!?]$/.test(reason) ? '' : '.'}`);
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <Modal
            isOpen
            onClose={onClose}
            isPersistent={isPersistent || isBusy}
            showCloseButton={!isBusy}
            title={title}
            Icon={Icon}
            tone={isDangerous ? 'warning' : 'accent'}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose} disabled={isBusy} autoFocus={isDangerous}>{cancelLabel}</Button>
                    <Button type="submit" form={formId} variant={isDangerous ? 'dangerFill' : 'primary'} disabled={!isReady} loading={isBusy}>{confirmLabel}</Button>
                </>
            }
        >
            <form id={formId} onSubmit={submit} className="grid gap-4 text-sm text-soft">
                {children}
                {error && <SettingError>{error}</SettingError>}
            </form>
        </Modal>
    );
};
