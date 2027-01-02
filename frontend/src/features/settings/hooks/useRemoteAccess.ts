import { useCallback, useEffect, useRef, useState } from 'react';
import type { remoteaccess } from '../../../wailsjs/go/models';
import { describeBackendError } from '../../../utils/passwordRules';
import { ACTIVITY_CHANGED_EVENT } from './useServerActivity';

const SERVER_STATUS_EVENT = 'server:status:changed';

interface RemoteAccessApi {
    GetRemoteAccessState(): Promise<remoteaccess.State>;
    CreatePairingCode(): Promise<remoteaccess.PairingGrant>;
    SetAllowRemotePasswordLogin(allowed: boolean): Promise<void>;
    SetServerBindAddress(address: string): Promise<void>;
    AllowServerName(name: string): Promise<void>;
    ForgetServerName(name: string): Promise<void>;
}

// @ts-ignore
export const remoteAccessApi = (): RemoteAccessApi => window.go.main.App;

export interface RemoteAccess {
    state: remoteaccess.State | null;
    loadError: string;
    refresh: () => Promise<remoteaccess.State | null>;
}

/** Who may connect to this computer, as the backend reports it. */
export const useRemoteAccess = (): RemoteAccess => {
    const [state, setState] = useState<remoteaccess.State | null>(null);
    const [loadError, setLoadError] = useState('');
    const isMounted = useRef(true);

    const refresh = useCallback(async () => {
        try {
            const latest = await remoteAccessApi().GetRemoteAccessState();
            if (isMounted.current) {
                setState(latest);
                setLoadError('');
            }
            return latest;
        } catch (error) {
            if (isMounted.current) setLoadError(describeBackendError(error));
            return null;
        }
    }, []);

    useEffect(() => {
        isMounted.current = true;
        refresh();
        // A refused device shows up as activity, and its name is part of the state.
        const listeners = [SERVER_STATUS_EVENT, ACTIVITY_CHANGED_EVENT].map(event =>
            // @ts-ignore
            window.runtime?.EventsOn?.(event, () => { refresh(); }));
        return () => {
            isMounted.current = false;
            listeners.forEach(stop => { if (typeof stop === 'function') stop(); });
        };
    }, [refresh]);

    return { state, loadError, refresh };
};
