import { useEffect, useState } from 'react';
import { usePackageContext } from '../context/PackageContext';
import { getStoredToken } from '../services/auth';

const fetchLibraryCounts = async (libraries: string[]): Promise<Record<string, number>> => {
    // @ts-ignore
    if (window.go?.main?.App) return window.go.main.App.GetLibraryCounts(libraries);

    const res = await fetch('/api/library/counts', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${getStoredToken() || ''}`,
        },
        body: JSON.stringify({ libraries }),
    });
    return res.ok ? res.json() : {};
};

/** Package count per library path, refreshed whenever the open library's packages change. */
export const useLibraryCounts = (libraries: string[]): Record<string, number> => {
    const { packages } = usePackageContext();
    const [counts, setCounts] = useState<Record<string, number>>({});

    useEffect(() => {
        if (libraries.length === 0) return;
        let isCurrent = true;
        fetchLibraryCounts(libraries)
            .then(result => { if (isCurrent) setCounts(result ?? {}); })
            .catch(error => console.error('Failed to fetch library counts:', error));
        return () => { isCurrent = false; };
    }, [libraries, packages]);

    return counts;
};
