import { useCallback, useEffect, useMemo, useState } from 'react';
import { EVENTS_MISSED, onHostEvent } from '../services/host';
import { fetchKnownPackages } from '../services/libraries';
import { ScanEvent, VarPackage } from '../types';
import { isSamePath } from '../utils/normalizePath';

type Update = React.SetStateAction<VarPackage[]>;
type PackagesByLibrary = Record<string, VarPackage[]>;

/** The packages of libraries shown beside the open one, as far as YAVAM knows them already. */
export const useOtherLibraries = (paths: string[]) => {
    const [known, setKnown] = useState<PackagesByLibrary>({});
    const key = paths.join('\n');

    const load = useCallback(async (path: string) => {
        try {
            const packages = await fetchKnownPackages(path);
            setKnown(previous => ({ ...previous, [path]: packages }));
        } catch (error) {
            console.error('Could not list the packages of another library:', error);
        }
    }, []);

    useEffect(() => {
        setKnown(previous => Object.fromEntries(Object.entries(previous).filter(([path]) => paths.includes(path))));
        const loadAll = () => paths.forEach(path => { void load(path); });
        loadAll();
        const stopCatchingUp = onHostEvent(EVENTS_MISSED, loadAll);
        const stopListening = onHostEvent<ScanEvent<unknown>>('library:changed', event => {
            const changed = paths.find(path => isSamePath(path, event?.libraryPath ?? ''));
            if (changed) void load(changed);
        });
        return () => { stopCatchingUp(); stopListening(); };
    }, [key, load]);

    const updateOtherPackages = useCallback((update: Update) => {
        if (typeof update !== 'function') return;
        setKnown(previous => Object.fromEntries(Object.entries(previous).map(([path, packages]) => [path, update(packages)])));
    }, []);

    const otherPackages = useMemo(() => paths.flatMap(path => known[path] ?? []), [known, key]);
    return { otherPackages, updateOtherPackages, reloadOtherLibrary: load };
};
