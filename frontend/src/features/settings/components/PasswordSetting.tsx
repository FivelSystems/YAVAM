import { useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { PasswordDialog } from './PasswordDialog';
import { SettingRow } from './SettingRow';

interface PasswordSettingProps {
    hasPassword: boolean;
    onChanged: () => void;
}

export const PasswordSetting = ({ hasPassword, onChanged }: PasswordSettingProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const close = () => {
        setIsOpen(false);
        onChanged();
    };
    return (
        <>
            <SettingRow title="Password" note="Other devices need it, or a pairing code, to get in.">
                <Button variant="secondary" onClick={() => setIsOpen(true)}>{hasPassword ? 'Change…' : 'Set…'}</Button>
            </SettingRow>
            <PasswordDialog isOpen={isOpen} onClose={close} />
        </>
    );
};
