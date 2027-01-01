import { VarPackage } from '../types';

const normalizePath = (path: string) => path.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();

export const isInLibraryRoot = (filePath: string, libraryPath: string): boolean => {
    const path = normalizePath(filePath);
    return path.substring(0, path.lastIndexOf('/')) === normalizePath(libraryPath);
};

/**
 * The family a package can be compared within, or null when it must be left alone: an unreadable
 * file cannot be trusted as a replacement, and files without a creator and name share nothing.
 */
export const comparableFamily = (pkg: VarPackage): string | null => {
    const { creator, packageName } = pkg.meta;
    if (pkg.isCorrupt || !creator || !packageName) return null;
    return `${creator}.${packageName}`.toLowerCase();
};

export const copyKey = (pkg: VarPackage) => `${pkg.meta.version}|${pkg.size}`;

export const findIdenticalCopies = (pkg: VarPackage, packages: VarPackage[]): VarPackage[] => {
    const family = comparableFamily(pkg);
    if (!family) return [];
    return packages.filter(other =>
        other.filePath !== pkg.filePath && comparableFamily(other) === family && copyKey(other) === copyKey(pkg));
};

export const groupBy = (packages: VarPackage[], keyOf: (pkg: VarPackage) => string | null): Map<string, VarPackage[]> => {
    const groups = new Map<string, VarPackage[]>();
    packages.forEach(pkg => {
        const key = keyOf(pkg);
        if (key === null) return;
        const group = groups.get(key);
        if (group) group.push(pkg);
        else groups.set(key, [pkg]);
    });
    return groups;
};

export const versionNumber = (pkg: VarPackage) => parseInt(pkg.meta.version) || 0;
