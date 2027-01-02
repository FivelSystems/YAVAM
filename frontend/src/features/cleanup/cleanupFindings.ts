import { FoundFile, FreeFile } from '../../services/cleanup';
import { CleanupKind, VarPackage } from '../../types';

/** A file that could be removed. */
export interface Finding {
    pkg: VarPackage;
    kind: CleanupKind;
    /** Inside the library, with slashes; empty for its top. */
    folder: string;
    isSuggested: boolean;
    note: string;
    /** Other packages or own files would miss it, for what is available online. */
    isNeeded: boolean;
}

export interface DuplicateSet {
    key: string;
    copies: Finding[];
}

export interface CleanupFindings {
    duplicateSets: DuplicateSet[];
    byKind: Record<CleanupKind, Finding[]>;
}

const MAIN_FOLDER_LABEL = 'Main folder';
export const shownFolder = (folder: string) => folder.split('/').join(' / ') || MAIN_FOLDER_LABEL;

export const packageFileId = (pkg: VarPackage) => pkg.fileName.toLowerCase().replace(/\.var(\.disabled)?$/, '');

const noteFor = ({ kind, reason, newerVersion, user }: FoundFile, pkg: VarPackage): string => {
    if (kind === 'corrupt') return 'Cannot be read';
    switch (reason) {
        case 'used': return `Used by ${user?.packageName || 'another package'}`;
        case 'own-files': return 'Used by your own files';
        case 'own-files-unread': return 'Your files are not read yet';
        case 'newer-disabled': return `v${newerVersion} is disabled`;
        case 'newer': return `v${pkg.meta.version}, you have v${newerVersion}`;
        default: return '';
    }
};

const noteForNeeded = (userCount: number, isUsedByOwnFiles: boolean) => {
    const users = [userCount > 0 && userCount.toLocaleString(), isUsedByOwnFiles && 'your files'].filter(Boolean);
    return users.length > 0 ? `Needed by ${users.join(' and ')}` : '';
};

/** Sorts what the backend found by kind. Files that left the list of packages meanwhile are dropped. */
export const sortFindings = (found: FoundFile[], freeFiles: FreeFile[], packages: VarPackage[]): CleanupFindings => {
    const byPath = new Map(packages.map(pkg => [pkg.filePath, pkg]));
    const byKind: CleanupFindings['byKind'] = { duplicate: [], obsolete: [], corrupt: [], online: [] };
    const sets = new Map<string, Finding[]>();
    found.forEach(file => {
        const pkg = byPath.get(file.filePath);
        if (!pkg) return;
        const finding = { pkg, kind: file.kind, folder: file.folder, isSuggested: file.isSuggested, note: noteFor(file, pkg), isNeeded: false };
        if (file.kind === 'duplicate') sets.set(file.set, [...(sets.get(file.set) ?? []), finding]);
        else byKind[file.kind].push(finding);
    });
    const duplicateSets = [...sets].map(([key, copies]) => ({ key, copies })).filter(({ copies }) => copies.length > 1);
    byKind.duplicate = duplicateSets.flatMap(({ copies }) => copies);
    byKind.online = freeFiles.flatMap(({ filePath, userCount, isUsedByOwnFiles = false }) => {
        const pkg = byPath.get(filePath);
        return pkg ? [{ pkg, kind: 'online' as const, folder: '', isSuggested: false, note: noteForNeeded(userCount, isUsedByOwnFiles), isNeeded: userCount > 0 || isUsedByOwnFiles }] : [];
    });
    return { duplicateSets, byKind };
};

/** The rule could not tell which copy should stay, and nobody has chosen yet. */
export const isUndecided = ({ copies }: DuplicateSet, isPicked: (finding: Finding) => boolean): boolean =>
    !copies.some(copy => copy.isSuggested || isPicked(copy));

/** What to know about the copies that stay, if it is not simply one like those that go. */
export const describeStaying = (copies: Finding[], isPicked: (finding: Finding) => boolean): string => {
    const going = copies.filter(isPicked), staying = copies.filter(copy => !isPicked(copy));
    if (staying.length === 0) return 'No copy stays';
    if (going.some(({ pkg }) => pkg.isEnabled) && staying.every(({ pkg }) => !pkg.isEnabled)) return 'Only a disabled copy stays';
    const names = new Set(staying.map(({ pkg }) => packageFileId(pkg)));
    return going.some(({ pkg }) => !names.has(packageFileId(pkg))) ? 'Only another file name stays' : '';
};
