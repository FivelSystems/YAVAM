import { useEffect } from 'react';
import { VarPackage } from '../types';

const DISABLED_ENDING = '.disabled';

/** The path of the same file once it is enabled or disabled. */
const switchedPath = (path: string) =>
    (path.toLowerCase().endsWith(DISABLED_ENDING) ? path.slice(0, -DISABLED_ENDING.length) : path + DISABLED_ENDING);

interface FollowedSelection {
    selectedIds: Set<string>;
    setSelectedIds: (paths: Set<string>) => void;
    selectedPackage: VarPackage | null;
    setSelectedPackage: (pkg: VarPackage | null) => void;
    setIsDetailsPanelOpen: (isOpen: boolean) => void;
}

interface FollowFilesOptions extends FollowedSelection {
    packages: VarPackage[];
    /** The list is complete, so a path that is not in it is gone. */
    isComplete: boolean;
}

/** Keeps the selection on the same packages when their files are enabled, disabled or deleted, by whichever device. */
export const useFollowFiles = ({ packages, isComplete, selectedIds, setSelectedIds, selectedPackage, setSelectedPackage, setIsDetailsPanelOpen }: FollowFilesOptions) => {
    useEffect(() => {
        if (selectedIds.size === 0 && !selectedPackage) return;
        const byPath = new Map(packages.map(pkg => [pkg.filePath, pkg]));
        const follow = (path: string) => byPath.get(path) ?? byPath.get(switchedPath(path));

        const followed = [...selectedIds].flatMap(path => follow(path)?.filePath ?? (isComplete ? [] : path));
        if (followed.length !== selectedIds.size || followed.some(path => !selectedIds.has(path))) setSelectedIds(new Set(followed));

        if (!selectedPackage || byPath.has(selectedPackage.filePath)) return;
        const moved = follow(selectedPackage.filePath);
        if (!moved && !isComplete) return;
        setSelectedPackage(moved ?? null);
        if (!moved) setIsDetailsPanelOpen(false);
    }, [packages, isComplete]);
};
