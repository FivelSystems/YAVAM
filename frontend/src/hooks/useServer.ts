import { useCallback, useEffect, useState } from 'react';
import { ToastType } from '../components/ui/Toast';
import { describeBackendError } from '../utils/passwordRules';

const SERVER_STATUS_EVENT = 'server:status:changed';
const DEFAULT_PORT = '18888';

// @ts-ignore
const hostApi = () => window.go?.main?.App;

/** The web server as the host controls it. Other devices only ever see the initial values. */
export const useServer = (addToast: (message: string, type: ToastType) => void) => {
    const [isRunning, setIsRunning] = useState(false);
    const [isSwitching, setIsSwitching] = useState(false);
    const [startsWithApp, setStartsWithApp] = useState(false);
    const [port, setPort] = useState(DEFAULT_PORT);
    const [localIP, setLocalIP] = useState('');
    const [allowsGuests, setAllowsGuests] = useState(false);

    useEffect(() => {
        const api = hostApi();
        if (!api) return;
        api.GetConfig().then((config: any) => {
            setStartsWithApp(config.serverEnabled);
            setPort(config.serverPort || DEFAULT_PORT);
            setAllowsGuests(config.publicAccess);
        }).catch((error: unknown) => console.error('Failed to load server config:', error));
        api.GetLocalIP?.().then(setLocalIP).catch(() => setLocalIP(''));
        api.IsServerRunning?.().then(setIsRunning).catch(() => setIsRunning(false));

        // @ts-ignore
        const listen = window.runtime?.EventsOn;
        const stopListening = listen?.(SERVER_STATUS_EVENT, (running: boolean) => setIsRunning(running));
        return () => { if (typeof stopListening === 'function') stopListening(); };
    }, []);

    /** Saves a setting, and shows the new value only once the backend accepted it. */
    const save = useCallback(async (request: () => Promise<void>, show: () => void) => {
        try {
            await request();
            show();
            return true;
        } catch (error) {
            addToast(`The setting was not saved: ${describeBackendError(error)}`, 'error');
            return false;
        }
    }, [addToast]);

    const setRunning = async (next: boolean) => {
        setIsSwitching(true);
        try {
            await (next ? hostApi().StartServer() : hostApi().StopServer());
            setIsRunning(next);
        } catch (error) {
            addToast(`The web server could not be ${next ? 'started' : 'stopped'}: ${describeBackendError(error)}`, 'error');
        } finally {
            setIsSwitching(false);
        }
    };

    return {
        isRunning, isSwitching, startsWithApp, port, localIP, allowsGuests,
        setRunning,
        saveStartsWithApp: (next: boolean) => save(() => hostApi().SetServerEnabled(next), () => setStartsWithApp(next)),
        savePort: (next: string) => save(() => hostApi().SetServerPort(next), () => setPort(next)),
        saveAllowsGuests: (next: boolean) => save(() => hostApi().SetPublicAccess(next), () => setAllowsGuests(next)),
    };
};
