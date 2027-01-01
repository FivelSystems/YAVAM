import { Library, VarPackage } from '../types';
import { hostApp, isHost, request } from './host';

export interface HostLibraries {
    setupDone: boolean;
    libraries: Library[];
}

/** What the index knows about a library as a whole. */
export interface LibrarySummary {
    count: number;
    bytes: number;
    corrupt: number;
}

interface WebConfig {
    setupDone: boolean;
    librarySettings?: Library[] | null;
}

export async function fetchLibraries(): Promise<HostLibraries> {
    if (!isHost()) {
        const config = await request<WebConfig | null>('/api/config');
        if (!config) throw new Error('The host returned no configuration');
        return { setupDone: config.setupDone, libraries: config.librarySettings ?? [] };
    }
    const [config, libraries] = await Promise.all([hostApp().GetConfig(), hostApp().GetLibraries()]);
    if (!config) throw new Error('The host returned no configuration');
    return { setupDone: config.setupDone, libraries: libraries ?? [] };
}

/** What YAVAM already knows about a library, without reading its folder again. */
export async function fetchKnownPackages(path: string): Promise<VarPackage[]> {
    const known: VarPackage[] | null = isHost()
        ? await hostApp().GetCachedPackages(path)
        : await request(`/api/library/packages?path=${encodeURIComponent(path)}`);
    return (known ?? []).map(pkg => ({ ...pkg, scanPhase: 'analyzed' as const }));
}

export const fetchLibrarySummaries = (libraries: string[]): Promise<Record<string, LibrarySummary> | null> =>
    (isHost() ? hostApp().GetLibrarySummaries(libraries) : request('/api/library/summaries', { libraries }));

export const unlockLibrary = (path: string, password: string) =>
    request('/api/library/unlock', { path, password });
