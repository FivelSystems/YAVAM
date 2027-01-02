import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../features/auth/AuthContext';
import { onHostEvent } from '../services/host';
import { OWN_FILES_CHANGED } from '../services/ownFiles';
import { fetchUsage, Usage } from '../services/usage';
import { Library } from '../types';

const UNKNOWN: Usage = { gap: 'unknown', unreadIn: [], isOwnChecked: false, ownFamilies: [] };

/** Asks again whenever a library or the user's own files were read. Guests are not told. */
export const useUsage = (libraries: Library[]) => {
    const { isGuest } = useAuth();
    const [usage, setUsage] = useState(UNKNOWN);
    useEffect(() => {
        if (isGuest || libraries.length === 0) {
            setUsage(UNKNOWN);
            return;
        }
        let latest = 0;
        const load = () => {
            const question = ++latest;
            const show = (answer: Usage) => { if (question === latest) setUsage(answer); };
            fetchUsage().then(answer => show(answer ?? UNKNOWN)).catch(error => {
                console.error('Could not find out which packages are unused:', error);
                show(UNKNOWN);
            });
        };
        load();
        const stops = [OWN_FILES_CHANGED, 'library:changed'].map(event => onHostEvent(event, load));
        return () => { latest = -1; stops.forEach(stop => stop()); };
    }, [libraries, isGuest]);

    const ownFamilies = useMemo(() => new Set(usage.ownFamilies), [usage]);
    return { usageGap: usage.gap, unreadIn: usage.unreadIn, isOwnChecked: usage.isOwnChecked, ownFamilies };
};
