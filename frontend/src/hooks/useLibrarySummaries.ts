import { useEffect, useState } from 'react';
import { usePackageContext } from '../context/PackageContext';
import { onHostChange } from '../services/host';
import { fetchLibrarySummaries, LibrarySummary } from '../services/libraries';

/** What YAVAM knows about each library as a whole, kept up to date with scans and actions. */
export const useLibrarySummaries = (libraries: string[]): Record<string, LibrarySummary> => {
    const { loading, scanQueue } = usePackageContext();
    const [summaries, setSummaries] = useState<Record<string, LibrarySummary>>({});
    const key = libraries.join('\n');

    useEffect(() => {
        if (libraries.length === 0) return;
        let isCurrent = true;
        const load = () => {
            fetchLibrarySummaries(libraries)
                .then(result => { if (isCurrent) setSummaries(result ?? {}); })
                .catch(error => console.error('Could not count the packages:', error));
        };
        load();
        const stopListening = onHostChange(['library:changed'], load);
        return () => {
            isCurrent = false;
            stopListening();
        };
    }, [key, loading, scanQueue.length]);

    return summaries;
};
