import { useState } from 'react';
import { Input } from '../../../components/ui/Input';
import { validateAdminPassword } from '../../../utils/passwordRules';

interface NewPasswordFieldsProps {
    /** Receives the password once it is allowed and typed twice, and an empty text until then. */
    onChange: (password: string) => void;
    /** Why the host refused the last one. */
    hostError?: string;
}

/** Asks for the password of the web server twice. */
export const NewPasswordFields = ({ onChange, hostError }: NewPasswordFieldsProps) => {
    const [password, setPassword] = useState('');
    const [repeated, setRepeated] = useState('');
    const ruleError = password ? validateAdminPassword(password) : null;

    const change = (next: string, nextRepeated: string) => {
        setPassword(next);
        setRepeated(nextRepeated);
        onChange(next && next === nextRepeated && !validateAdminPassword(next) ? next : '');
    };
    return (
        <>
            <Input aria-label="New password" placeholder="New password" type="password" autoComplete="new-password" autoFocus value={password} onChange={event => change(event.target.value, repeated)} error={ruleError ?? (hostError || undefined)} />
            <Input aria-label="Repeat the password" placeholder="Repeat the password" type="password" autoComplete="new-password" value={repeated} onChange={event => change(password, event.target.value)} error={repeated && repeated !== password ? 'The passwords are different.' : undefined} />
        </>
    );
};
