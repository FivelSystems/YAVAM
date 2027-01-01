import { useCallback, useEffect, useState } from 'react';
import type { remoteaccess } from '../../../wailsjs/go/models';
import { describeBackendError } from '../../../utils/passwordRules';
import { remoteAccessApi, RemoteAccess } from './useRemoteAccess';

const COUNTDOWN_TICK_MS = 1000;
const PAIRING_STATE_POLL_MS = 2000;

type PairingOutcome = 'expired' | 'used' | null;

const secondsUntil = (isoTime: string) => {
    const remaining = Math.ceil((new Date(isoTime).getTime() - Date.now()) / 1000);
    return Number.isFinite(remaining) ? Math.max(0, remaining) : 0;
};

/** A one-time code for another device. It lives only in component state: never persisted, never logged. */
export const usePairingCode = (refresh: RemoteAccess['refresh']) => {
    const [grant, setGrant] = useState<remoteaccess.PairingGrant | null>(null);
    const [secondsLeft, setSecondsLeft] = useState(0);
    const [outcome, setOutcome] = useState<PairingOutcome>(null);
    const [error, setError] = useState('');
    const [isCreating, setIsCreating] = useState(false);

    const create = useCallback(async () => {
        setIsCreating(true);
        setError('');
        setOutcome(null);
        try {
            const created = await remoteAccessApi().CreatePairingCode();
            setGrant(created);
            setSecondsLeft(secondsUntil(created.expiresAt));
        } catch (failure) {
            setGrant(null);
            setError(describeBackendError(failure));
        } finally {
            setIsCreating(false);
        }
    }, []);

    useEffect(() => {
        if (!grant) return;
        const countdown = setInterval(() => {
            const remaining = secondsUntil(grant.expiresAt);
            setSecondsLeft(remaining);
            if (remaining > 0) return;
            setGrant(null);
            setOutcome('expired');
        }, COUNTDOWN_TICK_MS);
        const redeemedCheck = setInterval(async () => {
            const latest = await refresh();
            if (!latest || latest.pairing?.active) return;
            setGrant(null);
            setOutcome(secondsUntil(grant.expiresAt) > 0 ? 'used' : 'expired');
        }, PAIRING_STATE_POLL_MS);
        return () => {
            clearInterval(countdown);
            clearInterval(redeemedCheck);
        };
    }, [grant, refresh]);

    return { grant, secondsLeft, outcome, error, isCreating, create };
};
