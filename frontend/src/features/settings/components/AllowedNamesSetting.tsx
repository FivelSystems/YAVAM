import { FormEvent, useState } from 'react';
import { MonitorCheck, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { describeBackendError } from '../../../utils/passwordRules';
import { remoteAccessApi, ServerNames } from '../hooks/useRemoteAccess';
import { useServerNames } from '../hooks/useServerNames';
import { nameInAddress } from '../serverNames';
import { RefusedNames } from './RefusedNames';
import { ServerName } from './ServerName';
import { SettingRow } from './SettingRow';

/** The names other devices may use for this computer, besides its own name and its addresses. */
export const AllowedNamesSetting = ({ names }: { names: ServerNames }) => {
    const { remove } = useServerNames();
    const [typed, setTyped] = useState('');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const name = nameInAddress(typed);
    const isReduced = name !== '' && name !== typed.trim().toLowerCase();

    const add = async (event: FormEvent) => {
        event.preventDefault();
        setIsSaving(true);
        try {
            await remoteAccessApi().AllowServerName(typed);
            setTyped('');
        } catch (failure) {
            setError(describeBackendError(failure));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <>
            <SettingRow title="Other names for this computer" note="Needed when you open YAVAM by a name instead of the address above, such as the one Tailscale gives this computer." />
            {names.allowed.length > 0 && (
                <ul aria-label="Allowed names" className="grid grid-cols-1 gap-1.5">
                    {names.allowed.map(allowed => (
                        <li key={allowed} className="flex items-center gap-3 min-h-[46px] rounded-3xl bg-surface pl-[18px] pr-1.5 py-1.5 text-sm">
                            <MonitorCheck size={17} aria-hidden="true" className="shrink-0 text-muted" />
                            <span className="flex-1 min-w-0"><ServerName name={allowed} /></span>
                            <Button variant="ghost" size="sm" aria-label={`Remove ${allowed}`} title="Remove" icon={<X size={16} />} onClick={() => remove(allowed)} />
                        </li>
                    ))}
                </ul>
            )}
            <form noValidate className="flex items-start gap-2" onSubmit={add}>
                <div className="flex-1 min-w-0">
                    <Input
                        aria-label="Another name for this computer" placeholder="For example, home" spellCheck={false} autoCapitalize="none" autoComplete="off"
                        value={typed} onChange={event => { setTyped(event.target.value); setError(''); }} disabled={isSaving}
                        aria-invalid={Boolean(error)} error={error || undefined}
                    />
                    {!error && isReduced && <p className="mt-1 text-xs text-soft">Adds <ServerName name={name} /></p>}
                </div>
                <Button type="submit" variant="secondary" disabled={isSaving || !typed.trim()}>Add</Button>
            </form>
            {names.refused.length > 0 && <RefusedNames names={names.refused} waiting={names.waiting} />}
        </>
    );
};
