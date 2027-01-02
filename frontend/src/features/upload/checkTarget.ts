import { fetchWithAuth } from '../../services/api';
import { hostApp, isHost, request } from '../../services/host';

export interface DiskSpace {
    free: number;
    total: number;
}

/** The space left where a library is, or null when it cannot be reached. */
export const readDiskSpace = async (library: string): Promise<DiskSpace | null> => {
    if (isHost()) return hostApp().GetDiskSpace(library);
    const response = await fetchWithAuth(`/api/disk-space?path=${encodeURIComponent(library)}`);
    return response.ok ? response.json() : null;
};

/** The names a library already holds. If that cannot be found out, adding such a file is still refused later. */
export const findDuplicates = async (names: string[], library: string): Promise<string[]> => {
    if (names.length === 0) return [];
    try {
        if (isHost()) return await hostApp().CheckCollisions(names, library) ?? [];
        return (await request<{ collisions?: string[] }>('/api/scan/collisions', { files: names, path: library })).collisions ?? [];
    } catch (error) {
        console.error('Could not look for duplicates:', error);
        return [];
    }
};
