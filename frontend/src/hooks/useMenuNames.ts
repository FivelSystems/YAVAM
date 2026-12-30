import { useCallback, useSyncExternalStore } from 'react';
import { useIsPhone } from './useIsPhone';

const listeners = new Set<() => void>();
const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    return () => { listeners.delete(onChange); };
};

/**
 * Whether the navigation shows names beside its icons. The rail and the settings share it, and
 * phone widths keep their own choice because the bar at the bottom has different room.
 */
export const useMenuNames = () => {
    const storageKey = useIsPhone() ? 'layout_menuNames_phone' : 'layout_menuNames';
    const hasNames = useSyncExternalStore(subscribe, () => localStorage.getItem(storageKey) !== 'false');
    const setHasNames = useCallback((next: boolean) => {
        localStorage.setItem(storageKey, String(next));
        listeners.forEach(notify => notify());
    }, [storageKey]);
    return { hasNames, setHasNames };
};
