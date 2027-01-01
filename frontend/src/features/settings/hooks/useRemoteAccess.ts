import { useCallback, useEffect, useRef, useState } from 'react';
import type { remoteaccess } from '../../../wailsjs/go/models';
import { describeBackendError } from '../../../utils/passwordRules';

const SERVER_STATUS_EVENT = 'server:status:changed';

interface RemoteAccessApi {
    GetRemoteAccessState(): Promise<remoteaccess.State>;
    CreatePairingCode(): Promise<remoteaccess.PairingGrant>;
    SetAllowRemotePasswordLogin(allowed: boolean): Promise<void>;
    SetServerBindAddress(address: string): Promise<void>;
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
        // @ts-ignore
        const stopListening = window.runtime?.EventsOn?.(SERVER_STATUS_EVENT, () => { refresh(); });
        return () => {
            isMounted.current = false;
            if (typeof stopListening === 'function') stopListening();
        };
    }, [refresh]);

    return { state, loadError, refresh };
};
