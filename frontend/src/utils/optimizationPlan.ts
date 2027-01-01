import { VarPackage } from '../types';

export interface MergeGroup {
    keep: VarPackage;
    delete: VarPackage[];
}

export interface VersionGroup {
    id: string;
    packages: VarPackage[];
}

export interface OptimizationPlan {
    mergePlan: MergeGroup[];
    resolveGroups: VersionGroup[];
}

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

/** Plans the clean-up of every family that `targets` belong to, looking at all copies in `packages`. */
export const buildOptimizationPlan = (
    targets: VarPackage[], packages: VarPackage[], libraryPath: string
): OptimizationPlan => {
    const mergePlan: MergeGroup[] = [];
    const resolveGroups: VersionGroup[] = [];
    const families = groupBy(packages, comparableFamily);

    // Enabled wins over location: keeping a disabled copy would switch the package off.
    const byKeepPreference = (a: VarPackage, b: VarPackage) =>
        Number(b.isEnabled) - Number(a.isEnabled)
        || Number(isInLibraryRoot(b.filePath, libraryPath)) - Number(isInLibraryRoot(a.filePath, libraryPath));

    new Set(targets.map(comparableFamily)).forEach(family => {
        const members = family === null ? undefined : families.get(family);
        if (!members) return;

        const distinct: VarPackage[] = [];
        groupBy(members, copyKey).forEach(copies => {
            const [keep, ...redundant] = [...copies].sort(byKeepPreference);
            if (redundant.length > 0) mergePlan.push({ keep, delete: redundant });
            distinct.push(keep);
        });

        if (distinct.length > 1) {
            const { creator, packageName } = distinct[0].meta;
            resolveGroups.push({
                id: `${creator}.${packageName}`,
                packages: distinct.sort((a, b) => versionNumber(b) - versionNumber(a) || byKeepPreference(a, b))
            });
        }
    });

    return { mergePlan, resolveGroups };
};
