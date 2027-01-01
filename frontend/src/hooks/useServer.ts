import { useCallback, useEffect, useState } from 'react';
import { ToastType } from '../components/ui/Toast';
import { describeBackendError } from '../utils/passwordRules';

const SERVER_LOG_EVENT = 'server:log';
const SERVER_STATUS_EVENT = 'server:status:changed';
const MAX_LOG_LINES = 500;
const DEFAULT_PORT = '18888';
const DEFAULT_CHECK_SECONDS = 15;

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
    const [checkSeconds, setCheckSeconds] = useState(DEFAULT_CHECK_SECONDS);
    const [log, setLog] = useState<string[]>([]);

    useEffect(() => {
        const api = hostApi();
        if (!api) return;
        api.GetConfig().then((config: any) => {
            setStartsWithApp(config.serverEnabled);
            setPort(config.serverPort || DEFAULT_PORT);
            setAllowsGuests(config.publicAccess);
            setCheckSeconds(config.authPollInterval || DEFAULT_CHECK_SECONDS);
        }).catch((error: unknown) => console.error('Failed to load server config:', error));
        api.GetLocalIP?.().then(setLocalIP).catch(() => setLocalIP(''));
        api.IsServerRunning?.().then(setIsRunning).catch(() => setIsRunning(false));

        // @ts-ignore
        const listen = window.runtime?.EventsOn;
        const stopListening = [
            listen?.(SERVER_STATUS_EVENT, (running: boolean) => setIsRunning(running)),
            listen?.(SERVER_LOG_EVENT, (line: string) => setLog(previous => [...previous, line].slice(-MAX_LOG_LINES))),
        ];
        return () => stopListening.forEach(stop => { if (typeof stop === 'function') stop(); });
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
            addToast(`Phone access could not be turned ${next ? 'on' : 'off'}: ${describeBackendError(error)}`, 'error');
        } finally {
            setIsSwitching(false);
        }
    };

    return {
        isRunning, isSwitching, startsWithApp, port, localIP, allowsGuests, checkSeconds, log,
        setRunning,
        saveStartsWithApp: (next: boolean) => save(() => hostApi().SetServerEnabled(next), () => setStartsWithApp(next)),
        savePort: (next: string) => save(() => hostApi().SetServerPort(next), () => setPort(next)),
        saveAllowsGuests: (next: boolean) => save(() => hostApi().SetPublicAccess(next), () => setAllowsGuests(next)),
        saveCheckSeconds: (next: number) => save(() => hostApi().SetAuthPollInterval(next), () => setCheckSeconds(next)),
        clearLog: () => setLog([]),
    };
};
