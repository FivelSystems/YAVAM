import { CleanupItem, CleanupKind, VarPackage } from '../../types';
import { comparableFamily, copyKey, groupBy, versionNumber } from '../../utils/optimizationPlan';

/** Which copy of a duplicate is suggested for keeping. */
export type KeepRule = 'folder' | 'newest' | 'oldest';

export interface KeepPreference {
    rule: KeepRule;
    /** The folder to prefer under the `folder` rule, or null for any folder. */
    folder: string | null;
}

/** A file that could be removed. */
export interface Finding {
    pkg: VarPackage;
    kind: CleanupKind;
    isSuggested: boolean;
    note: string;
}

export interface DuplicateSet {
    key: string;
    copies: Finding[];
}

export interface CleanupFindings {
    duplicateSets: DuplicateSet[];
    byKind: Record<CleanupKind, Finding[]>;
}

/** The folder a package is in, relative to the library. Empty for the library's main folder. */
export const folderOf = (pkg: VarPackage, libraryPath: string): string => {
    const segments = pkg.filePath.slice(libraryPath.replace(/[\\/]+$/, '').length).split(/[\\/]/).filter(Boolean);
    return segments.slice(0, -1).join(' / ');
};

export const packageFileId = (pkg: VarPackage) => pkg.fileName.toLowerCase().replace(/\.var(\.disabled)?$/, '');
const declaredId = (pkg: VarPackage) => `${pkg.meta.creator}.${pkg.meta.packageName}.${pkg.meta.version}`.toLowerCase();
const familyOf = (pkg: VarPackage) => `${pkg.meta.creator}.${pkg.meta.packageName}`.toLowerCase();
const fileDate = (pkg: VarPackage) => Date.parse(pkg.creationDate ?? '') || 0;
const hasVersionNumber = (pkg: VarPackage) => /^\d+$/.test(pkg.meta.version);

/**
 * The copy to keep, or undefined when only the user can decide. An enabled copy is never given
 * up for a disabled one, because VaM would lose a package it loads today.
 */
const suggestKeeper = (copies: VarPackage[], { rule, folder }: KeepPreference, libraryPath: string): VarPackage | undefined => {
    // VaM finds packages by file name, so copies under different names are not interchangeable.
    if (new Set(copies.map(packageFileId)).size > 1) return undefined;

    if (rule === 'folder') {
        const fitting = copies.filter(copy => {
            const place = folderOf(copy, libraryPath);
            return folder === null ? place !== '' : place === folder;
        });
        const [only] = fitting;
        return fitting.length === 1 && (only.isEnabled || copies.every(copy => !copy.isEnabled)) ? only : undefined;
    }

    const direction = rule === 'oldest' ? 1 : -1;
    return [...copies].sort((a, b) => Number(b.isEnabled) - Number(a.isEnabled) || direction * (fileDate(a) - fileDate(b)))[0];
};

const findDuplicates = (packages: VarPackage[], preference: KeepPreference, libraryPath: string): DuplicateSet[] =>
    [...groupBy(packages, pkg => { const family = comparableFamily(pkg); return family && `${family}|${copyKey(pkg)}`; })]
        .filter(([, copies]) => copies.length > 1)
        .map(([key, copies]) => {
            const keeper = suggestKeeper(copies, preference, libraryPath);
            return {
                key,
                copies: [...copies]
                    .sort((a, b) => a.filePath.localeCompare(b.filePath))
                    .map(pkg => ({ pkg, kind: 'duplicate' as const, isSuggested: keeper !== undefined && pkg !== keeper, note: '' })),
            };
        });

/** Versions newer than `pkg` among `candidates`, the best replacement first. */
const newerVersions = (pkg: VarPackage, candidates: VarPackage[]): VarPackage[] =>
    !hasVersionNumber(pkg) ? [] : candidates
        .filter(other => hasVersionNumber(other) && versionNumber(other) > versionNumber(pkg))
        .sort((a, b) => Number(b.isEnabled) - Number(a.isEnabled) || versionNumber(b) - versionNumber(a));

/** Who asks for an exact version, by lower-case package id. */
const indexExactRequests = (packages: VarPackage[]): Map<string, VarPackage[]> => {
    const requests = new Map<string, VarPackage[]>();
    packages.forEach(pkg => Object.keys(pkg.meta.dependencies ?? {}).forEach(id => {
        const key = id.trim().toLowerCase();
        const users = requests.get(key);
        if (users) users.push(pkg);
        else requests.set(key, [pkg]);
    }));
    return requests;
};

const findObsolete = (packages: VarPackage[], isTaken: (pkg: VarPackage) => boolean): Finding[] => {
    const families = groupBy(packages, comparableFamily);
    const exactRequests = indexExactRequests(packages);
    const localFamilies = new Set(packages.map(familyOf));

    const judge = (pkg: VarPackage, replacement: VarPackage): Pick<Finding, 'isSuggested' | 'note'> => {
        const user = [declaredId(pkg), packageFileId(pkg)].flatMap(id => exactRequests.get(id) ?? []).find(other => familyOf(other) !== familyOf(pkg));
        if (user) return { isSuggested: false, note: `Used by ${user.meta.packageName || user.fileName}` };
        // Which version another library asks for is not known here.
        if (pkg.referencedBy?.some(family => !localFamilies.has(family.toLowerCase()))) return { isSuggested: false, note: 'May be used in another library' };
        if (pkg.isEnabled && !replacement.isEnabled) return { isSuggested: false, note: `v${replacement.meta.version} is disabled` };
        return { isSuggested: true, note: `v${pkg.meta.version}, you have v${replacement.meta.version}` };
    };

    return packages.flatMap(pkg => {
        const family = comparableFamily(pkg);
        if (family === null || isTaken(pkg)) return [];
        const [replacement] = newerVersions(pkg, families.get(family) ?? []);
        return replacement ? [{ pkg, kind: 'obsolete' as const, ...judge(pkg, replacement) }] : [];
    });
};

/** Everything that could go from a library. A file is listed under one kind only. */
export const findCleanup = (packages: VarPackage[], libraryPath: string, preference: KeepPreference): CleanupFindings => {
    const duplicateSets = findDuplicates(packages, preference, libraryPath);
    const duplicates = duplicateSets.flatMap(set => set.copies);
    const duplicatePaths = new Set(duplicates.map(finding => finding.pkg.filePath));
    return {
        duplicateSets,
        byKind: {
            duplicate: duplicates,
            obsolete: findObsolete(packages, pkg => duplicatePaths.has(pkg.filePath)),
            corrupt: packages.filter(pkg => pkg.isCorrupt).map(pkg => ({ pkg, kind: 'corrupt' as const, isSuggested: true, note: 'Cannot be read' })),
        },
    };
};

/** One confirmed removal and the file that stays in its place, if any. */
export interface PlannedRemoval {
    finding: Finding;
    keeper?: VarPackage;
}

/** Pairs every picked file with what stays instead of it, never with another picked file. */
export const planRemovals = (picked: Finding[], packages: VarPackage[], { duplicateSets }: CleanupFindings): PlannedRemoval[] => {
    const pickedPaths = new Set(picked.map(finding => finding.pkg.filePath));
    const staying = packages.filter(pkg => !pickedPaths.has(pkg.filePath));
    const stayingByFamily = groupBy(staying, comparableFamily);
    const keeperOfCopy = new Map<string, VarPackage | undefined>();
    duplicateSets.forEach(({ copies }) => {
        const kept = copies.map(copy => copy.pkg).filter(pkg => !pickedPaths.has(pkg.filePath));
        const keeper = kept.find(pkg => pkg.isEnabled) ?? kept[0];
        copies.forEach(copy => keeperOfCopy.set(copy.pkg.filePath, keeper));
    });

    return picked.map(finding => {
        if (finding.kind === 'corrupt') return { finding };
        if (finding.kind === 'duplicate') return { finding, keeper: keeperOfCopy.get(finding.pkg.filePath) };
        const family = comparableFamily(finding.pkg);
        return { finding, keeper: newerVersions(finding.pkg, (family && stayingByFamily.get(family)) || [])[0] };
    });
};

export const toCleanupItem = ({ finding: { pkg, kind }, keeper }: PlannedRemoval): CleanupItem =>
    ({ filePath: pkg.filePath, kind, size: pkg.size, keeperPath: keeper?.filePath ?? '' });
