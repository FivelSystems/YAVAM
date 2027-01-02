import { useEffect, useState } from 'react';
import { KeyRound, Lock } from 'lucide-react';
import { Input } from '../../../components/ui/Input';
import { useLibraryContext } from '../../../context/LibraryContext';
import { useToasts } from '../../../context/ToastContext';
import { useLibraryAccess } from '../../../hooks/useLibraryAccess';
import { getAuthStatus } from '../../../services/auth';
import { hostApp } from '../../../services/host';
import { unlockLibrary } from '../../../services/libraries';
import { useLibraryWindow } from '../LibraryWindowContext';
import { FormDialog } from './FormDialog';

/** Mirrors pkg/manager/libraries.go; the backend stays authoritative. */
const MIN_LIBRARY_PASSWORD_LENGTH = 4;

export const LibraryPasswordDialog = ({ path }: { path: string }) => {
    const { nameOf } = useLibraryContext();
    const { addToast } = useToasts();
    const { close } = useLibraryWindow();
    const [password, setPassword] = useState('');
    const [repeated, setRepeated] = useState('');
    const isTooShort = password.length > 0 && [...password].length < MIN_LIBRARY_PASSWORD_LENGTH;

    const save = async () => {
        await hostApp().SetLibraryPassword(path, password);
        addToast('Password set', 'success');
        close();
    };
    return (
        <FormDialog title={`Password for ${nameOf(path)}`} Icon={KeyRound} confirmLabel="Set password" isPersistent={Boolean(password || repeated)} isReady={Boolean(password) && !isTooShort && password === repeated} onConfirm={save} onClose={close}>
            <p>Other devices need it to open this library, on top of signing in. This computer never asks. Devices that have it open now have to type it too.</p>
            <Input aria-label="New password" placeholder="New password" type="password" autoComplete="new-password" autoFocus value={password} onChange={e => setPassword(e.target.value)} error={isTooShort ? `Use at least ${MIN_LIBRARY_PASSWORD_LENGTH} characters.` : undefined} />
            <Input aria-label="Repeat the password" placeholder="Repeat the password" type="password" autoComplete="new-password" value={repeated} onChange={e => setRepeated(e.target.value)} error={repeated && repeated !== password ? 'The passwords are different.' : undefined} />
        </FormDialog>
    );
};

/** Opens a locked library on this device, which stays signed in whatever is typed. */
export const UnlockLibraryDialog = ({ path }: { path: string }) => {
    const { nameOf, openLibrary, reloadHostLibraries } = useLibraryContext();
    const { needsOwnPassword } = useLibraryAccess();
    const { close, closeAll } = useLibraryWindow();
    const [typed, setTyped] = useState('');
    const [allowsPassword, setAllowsPassword] = useState(false);
    const hasOwnPassword = needsOwnPassword(path);

    useEffect(() => {
        if (hasOwnPassword) return;
        getAuthStatus().then(status => setAllowsPassword(status.passwordLoginAllowed)).catch(() => setAllowsPassword(false));
    }, [hasOwnPassword]);

    const label = hasOwnPassword ? 'Password of this library' : allowsPassword ? 'Pairing code or password' : 'Code shown on your computer';
    const unlock = async () => {
        await unlockLibrary(path, typed);
        await reloadHostLibraries();
        openLibrary(path);
        closeAll();
    };
    return (
        <FormDialog title={`${nameOf(path)} is locked`} Icon={Lock} confirmLabel="Open library" isPersistent={Boolean(typed)} isReady={Boolean(typed)} onConfirm={unlock} onClose={close}>
            {!hasOwnPassword && <p>Sign in once more to open this one.</p>}
            <label className="grid gap-2 font-semibold text-content">
                {label}
                <Input type={hasOwnPassword || allowsPassword ? 'password' : 'text'} autoComplete="off" autoFocus value={typed} onChange={e => setTyped(e.target.value)} />
            </label>
            {!hasOwnPassword && <p>On your computer: Settings, Web server, Pair a device.</p>}
            <p>You stay signed in either way.</p>
        </FormDialog>
    );
};
