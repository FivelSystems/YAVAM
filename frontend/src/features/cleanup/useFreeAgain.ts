import { useCallback, useEffect, useState } from 'react';
import { findFreeAgain, FreeAgain } from '../../services/cleanup';
import { tryHubAgain } from '../../services/discover';
import { VarPackage } from '../../types';
import { useDiscover } from '../discover/DiscoverContext';

/** What the VaM Hub offers for free from a library. It is asked only after `ask`, and again when the packages change. */
export const useFreeAgain = (libraryPath: string, packages: VarPackage[]) => {
    const { isOnline } = useDiscover();
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState<FreeAgain | null>(null);
    const [error, setError] = useState<unknown>(null);
    const [isAsking, setIsAsking] = useState(false);

    useEffect(() => {
        if (!isOnline || attempt === 0) return;
        let isCurrent = true;
        const settle = (next: FreeAgain | null, failure: unknown) => {
            if (!isCurrent) return;
            setResult(next);
            setError(failure);
            setIsAsking(false);
        };
        setIsAsking(true);
        findFreeAgain(libraryPath).then(next => settle(next, null)).catch(failure => settle(null, failure));
        return () => { isCurrent = false; };
    }, [libraryPath, packages, isOnline, attempt]);

    const ask = useCallback(async () => {
        setError(null);
        setIsAsking(true);
        await tryHubAgain().catch(() => undefined);
        setAttempt(number => number + 1);
    }, []);

    return { isOnline, result: isOnline ? result : null, error, isAsking, ask };
};

export type FreeAgainSearch = ReturnType<typeof useFreeAgain>;
