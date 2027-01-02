import { useToasts } from '../../../context/ToastContext';
import { describeBackendError } from '../../../utils/passwordRules';
import { ServerName } from '../components/ServerName';
import { shortName } from '../serverNames';
import { remoteAccessApi } from './useRemoteAccess';

const NAME_TOAST = 'server-name';

/** Allows or removes a name for this computer and says what that means, with a way back. */
export const useServerNames = () => {
    const { addToast, showToast } = useToasts();
    const attempt = (change: Promise<void>, onDone?: () => void) => {
        change.then(onDone).catch(error => addToast(describeBackendError(error), 'error'));
    };
    const tell = (message: string, note: JSX.Element, undo: () => Promise<void>) =>
        showToast({ id: NAME_TOAST, type: 'success', message, note, actions: [{ label: 'Undo', run: () => attempt(undo()) }] });

    const allow = (name: string) => attempt(
        remoteAccessApi().AllowServerName(name),
        () => tell('Name allowed', <>Open <ServerName name={shortName(name)} /> again on the other device.</>, () => remoteAccessApi().ForgetServerName(name)),
    );
    const remove = (name: string) => attempt(
        remoteAccessApi().ForgetServerName(name),
        () => tell('Name removed', <>Devices can’t open YAVAM as <ServerName name={shortName(name)} /> any more.</>, () => remoteAccessApi().AllowServerName(name)),
    );
    const settle = (names: string[], isIgnored: boolean) => attempt(remoteAccessApi().SettleServerNames(names, isIgnored));
    return { allow, remove, settle };
};
