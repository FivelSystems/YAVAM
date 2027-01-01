import { useCallback, useState } from 'react';
import { VarPackage } from '../../types';
import { normalizePath } from '../../utils/normalizePath';

const storageKey = (libraryPath: string) => `cleanup_ignored:${normalizePath(libraryPath)}`;
const ignoredId = (pkg: VarPackage) => pkg.fileName.toLowerCase().replace(/\.disabled$/, '');

const readIgnored = (key: string): string[] => {
    try {
        const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
        return Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : [];
    } catch {
        return [];
    }
};

/** Packages the user never wants suggested in this library. Remembered on this device. */
export const useIgnoredPackages = (libraryPath: string) => {
    const key = storageKey(libraryPath);
    const [ignored, setIgnored] = useState(() => readIgnored(key));

    const save = useCallback((next: string[]) => {
        localStorage.setItem(key, JSON.stringify(next));
        setIgnored(next);
    }, [key]);

    return {
        ignoredCount: ignored.length,
        isIgnored: useCallback((pkg: VarPackage) => ignored.includes(ignoredId(pkg)), [ignored]),
        ignore: (...packages: VarPackage[]) => save([...new Set([...ignored, ...packages.map(ignoredId)])]),
        clearIgnored: () => save([]),
    };
};
