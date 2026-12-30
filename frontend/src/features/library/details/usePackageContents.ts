import { useEffect, useState } from 'react';
import { fetchWithAuth } from '../../../services/api';

export interface PackageContent {
    filePath: string;
    fileName: string;
    type: string;
    thumbnailBase64?: string;
    size: number;
}

const requestContents = async (filePath: string): Promise<PackageContent[]> => {
    if (window.go) return (await window.go.main.App.GetPackageContents(filePath)) ?? [];

    const response = await fetchWithAuth('/api/contents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath }),
    });
    if (!response.ok) throw new Error(`Failed to fetch contents (HTTP ${response.status})`);
    return (await response.json()) ?? [];
};

/** The items inside a package. Mount the consumer once per package: results are not cleared when the path changes. */
export const usePackageContents = (filePath: string) => {
    const [contents, setContents] = useState<PackageContent[]>([]);
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

    useEffect(() => {
        let isActive = true;
        requestContents(filePath)
            .then(items => {
                if (!isActive) return;
                setContents(items);
                setState('ready');
            })
            .catch(error => {
                console.error(error);
                if (isActive) setState('failed');
            });
        return () => { isActive = false; };
    }, [filePath]);

    return { contents, state };
};
