import { useEffect, useState } from 'react';

export const ACTIVITY_CHANGED_EVENT = 'server:activity:changed';

export type ActivityKind = 'paired' | 'signed-in' | 'disconnected' | 'wrong-password' | 'wrong-code' | 'refused' | 'enabled' | 'disabled' | 'deleted' | 'installed' | 'downloaded';

export interface ActivityEntry {
    at: string;
    kind: ActivityKind;
    /** The name the device gave itself. Empty when it gave none. */
    device: string;
    address: string;
    package?: string;
    /** How often it happened in a row, or how many packages changed. */
    times: number;
}

/** What other devices did through the web server, newest first. Undefined while loading. */
export const useServerActivity = () => {
    const [entries, setEntries] = useState<ActivityEntry[]>();

    useEffect(() => {
        const load = () => {
            // @ts-ignore
            window.go.main.App.GetServerActivity().then(setEntries).catch((error: unknown) => console.error('Failed to load the activity:', error));
        };
        load();
        // @ts-ignore
        const stopListening = window.runtime?.EventsOn?.(ACTIVITY_CHANGED_EVENT, load);
        return () => { if (typeof stopListening === 'function') stopListening(); };
    }, []);

    return entries;
};
