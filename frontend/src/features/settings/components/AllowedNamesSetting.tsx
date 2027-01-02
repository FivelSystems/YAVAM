import { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { describeBackendError } from '../../../utils/passwordRules';
import { remoteAccessApi, RemoteAccess } from '../hooks/useRemoteAccess';
import { SettingRow, SettingWarning } from './SettingRow';

interface AllowedNamesSettingProps {
    names: string[];
    /** The last name a device used in vain, or nothing. */
    refusedName: string;
    refresh: RemoteAccess['refresh'];
}

/** The names other devices may use for this computer, besides its own name and its addresses. */
export const AllowedNamesSetting = ({ names, refusedName, refresh }: AllowedNamesSettingProps) => {
    const [typed, setTyped] = useState('');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const save = async (change: () => Promise<void>) => {
        setIsSaving(true);
        setError('');
        try {
            await change();
            return true;
        } catch (failure) {
            setError(describeBackendError(failure));
            return false;
        } finally {
            await refresh();
            setIsSaving(false);
        }
    };
    const allow = (name: string) => save(() => remoteAccessApi().AllowServerName(name));
    const addTyped = async () => { if (await allow(typed)) setTyped(''); };

    return (
        <>
            {refusedName && (
                <SettingWarning>
                    <p>A device tried to open YAVAM as <b className="break-all">{refusedName}</b> and was refused. Allow it only if you typed that name yourself.</p>
                    <Button size="sm" className="mt-2.5" onClick={() => allow(refusedName)} disabled={isSaving}>Allow this name</Button>
                </SettingWarning>
            )}
            <SettingRow title="Other names for this computer" note="Add the name you type on the other device, such as the one Tailscale gives this computer." />
            {names.length > 0 && (
                <ul aria-label="Allowed names" className="flex flex-wrap gap-2">
                    {names.map(name => (
                        <li key={name} className="flex items-center gap-1 min-w-0 rounded-pill bg-surface pl-3.5 pr-1 py-1 text-sm text-content">
                            <span className="font-mono break-all">{name}</span>
                            <Button variant="ghost" size="sm" aria-label={`Stop answering to ${name}`} icon={<X size={14} />} onClick={() => save(() => remoteAccessApi().ForgetServerName(name))} disabled={isSaving} />
                        </li>
                    ))}
                </ul>
            )}
            <form className="flex items-start gap-2" onSubmit={event => { event.preventDefault(); void addTyped(); }}>
                <div className="flex-1 min-w-0">
                    <Input aria-label="Name of this computer" placeholder="home" value={typed} spellCheck={false} onChange={event => setTyped(event.target.value)} disabled={isSaving} error={error || undefined} />
                </div>
                <Button type="submit" variant="secondary" disabled={isSaving || !typed.trim()}>Add</Button>
            </form>
        </>
    );
};
