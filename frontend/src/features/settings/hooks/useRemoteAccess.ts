import { useCallback, useEffect, useRef, useState } from 'react';
import type { remoteaccess } from '../../../wailsjs/go/models';
import { describeBackendError } from '../../../utils/passwordRules';
import { ACTIVITY_CHANGED_EVENT } from './useServerActivity';

const SERVER_STATUS_EVENT = 'server:status:changed';
const NAMES_CHANGED_EVENT = 'server:names:changed';

/** What devices call this computer. */
export interface ServerNames {
    /** They work besides the computer's own name and its addresses. */
    allowed: string[];
    /** The last ones used in vain, newest first. */
    refused: string[];
    /** The refused ones the user still has to be asked about. */
    waiting: string[];
}

export interface RemoteState {
    hasCustomPassword: boolean;
    allowRemotePasswordLogin: boolean;
    serverBindAddress: string;
    names: ServerNames;
    pairing: { active: boolean; expiresAt: string };
}

interface RemoteAccessApi {
    GetRemoteAccessState(): Promise<RemoteState>;
    CreatePairingCode(): Promise<remoteaccess.PairingGrant>;
    SetAllowRemotePasswordLogin(allowed: boolean): Promise<void>;
    SetServerBindAddress(address: string): Promise<void>;
    AllowServerName(name: string): Promise<void>;
    ForgetServerName(name: string): Promise<void>;
    SettleServerNames(names: string[], isIgnored: boolean): Promise<void>;
}

// @ts-ignore
export const remoteAccessApi = (): RemoteAccessApi => window.go.main.App;

export interface RemoteAccess {
    state: RemoteState | null;
    loadError: string;
    refresh: () => Promise<RemoteState | null>;
}

/** Who may connect to this computer, as the backend reports it. */
export const useRemoteAccess = (): RemoteAccess => {
    const [state, setState] = useState<RemoteState | null>(null);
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
        const listeners = [SERVER_STATUS_EVENT, ACTIVITY_CHANGED_EVENT, NAMES_CHANGED_EVENT].map(event =>
            // @ts-ignore
            window.runtime?.EventsOn?.(event, () => { refresh(); }));
        return () => {
            isMounted.current = false;
            listeners.forEach(stop => { if (typeof stop === 'function') stop(); });
        };
    }, [refresh]);

    return { state, loadError, refresh };
};
