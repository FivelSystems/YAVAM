import { useMemo, useState } from 'react';
import { KeepPreference } from '../../services/cleanup';
import { VarPackage } from '../../types';
import { CleanupFindings, Finding, sortFindings } from './cleanupFindings';
import { CLEANUP_KINDS } from './kinds';
import { useCleanupAnswer } from './useCleanupAnswer';
import { useFreeAgain } from './useFreeAgain';
import { useIgnoredPackages } from './useIgnoredPackages';

export interface FolderCount {
    folder: string;
    total: number;
}

const countFolders = ({ duplicateSets }: CleanupFindings): FolderCount[] => {
    const totals = new Map<string, number>();
    duplicateSets.forEach(set => new Set(set.copies.map(copy => copy.folder))
        .forEach(folder => totals.set(folder, (totals.get(folder) ?? 0) + 1)));
    return [...totals].map(([folder, total]) => ({ folder, total })).sort((a, b) => b.total - a.total || a.folder.localeCompare(b.folder));
};

/** What Cleanup found in a library and which of it is picked: the suggestions, changed by what the user ticked. */
export const useCleanupSelection = (packages: VarPackage[], libraryPath: string) => {
    const [preference, setPreferenceState] = useState<KeepPreference>({ rule: 'folder', folder: null });
    const [ticks, setTicks] = useState<ReadonlyMap<string, boolean>>(new Map());
    const { ignoredCount, isIgnored, ignore, clearIgnored } = useIgnoredPackages(libraryPath);
    const { answer, error, isLoading, retry } = useCleanupAnswer(libraryPath, packages, preference);
    const online = useFreeAgain(libraryPath, packages);

    // Ignored after the search, so an ignored package still counts as a newer version or a user of others.
    const findings = useMemo<CleanupFindings>(() => {
        const all = sortFindings(answer?.findings ?? [], online.result?.filePaths ?? [], packages);
        const isShown = (finding: Finding) => !isIgnored(finding.pkg);
        const duplicateSets = all.duplicateSets.filter(set => set.copies.every(isShown));
        return {
            duplicateSets,
            byKind: {
                duplicate: duplicateSets.flatMap(set => set.copies),
                obsolete: all.byKind.obsolete.filter(isShown),
                corrupt: all.byKind.corrupt.filter(isShown),
                online: all.byKind.online.filter(isShown),
            },
        };
    }, [answer, online.result, packages, isIgnored]);
    const folders = useMemo(() => countFolders(findings), [findings]);
    const replaceable = useMemo(() => {
        const shown = new Set(findings.byKind.corrupt.map(({ pkg }) => pkg.filePath));
        return online.result?.replaceable.filter(({ filePath }) => shown.has(filePath)).map(({ id }) => id) ?? [];
    }, [findings, online.result]);

    const isPicked = (finding: Finding) => ticks.get(finding.pkg.filePath) ?? finding.isSuggested;
    const pick = (targets: Finding[], value: boolean) =>
        setTicks(previous => new Map([...previous, ...targets.map(target => [target.pkg.filePath, value] as const)]));

    /** A new rule starts over: choices made by hand under the old one would only confuse. */
    const setPreference = (next: KeepPreference) => {
        const duplicatePaths = new Set(findings.byKind.duplicate.map(finding => finding.pkg.filePath));
        setTicks(previous => new Map([...previous].filter(([path]) => !duplicatePaths.has(path))));
        setPreferenceState(next);
    };

    return {
        answer, error, isLoading, retry, online, replaceable,
        findings, folders, preference, setPreference,
        isPicked, pick,
        picked: CLEANUP_KINDS.flatMap(({ id }) => findings.byKind[id].filter(isPicked)),
        ignoredCount, ignore, clearIgnored,
    };
};

export type CleanupSelection = ReturnType<typeof useCleanupSelection>;
