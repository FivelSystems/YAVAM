import { useEffect, useRef } from 'react';
import { useIsReachable } from '../services/connection';
import { isHost } from '../services/host';

const LONG_AWAY_MS = 60_000;

/** Asks a browser to load its lists again after it may have missed changes: when the connection is back, or the page was out of sight for a while. */
export const useListUpkeep = (reload: () => void) => {
    const isReachable = useIsReachable();
    const wasLost = useRef(false);
    const latest = useRef(reload);
    latest.current = reload;

    useEffect(() => {
        if (isReachable && wasLost.current) latest.current();
        wasLost.current = !isReachable;
    }, [isReachable]);

    useEffect(() => {
        if (isHost()) return;
        let hiddenSince = 0;
        const check = () => {
            if (document.hidden) hiddenSince = Date.now();
            else if (hiddenSince && Date.now() - hiddenSince > LONG_AWAY_MS) latest.current();
        };
        document.addEventListener('visibilitychange', check);
        return () => document.removeEventListener('visibilitychange', check);
    }, []);
};
