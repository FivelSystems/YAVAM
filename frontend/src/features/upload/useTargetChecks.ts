import { useEffect, useState } from 'react';
import { DiskSpace, findDuplicates, readDiskSpace } from './checkTarget';

export interface TargetCheck {
    /** Null if the library cannot be reached. */
    space: DiskSpace | null;
    /** The names it holds already. */
    duplicates: string[];
}

/** What is known about each library that files would be added to. Empty while it is being found out. */
export const useTargetChecks = (isOpen: boolean, targets: string[], names: string[]) => {
    const [checks, setChecks] = useState<Record<string, TargetCheck>>({});
    const [isChecking, setIsChecking] = useState(false);
    const subject = JSON.stringify([targets, names]);

    useEffect(() => {
        if (!isOpen || targets.length === 0) return;
        let isCurrent = true;
        setIsChecking(true);
        const check = async (library: string) => {
            const [space, duplicates] = await Promise.all([readDiskSpace(library).catch(() => null), findDuplicates(names, library)]);
            return [library, { space, duplicates }] as const;
        };
        Promise.all(targets.map(check)).then(results => {
            if (!isCurrent) return;
            setChecks(Object.fromEntries(results));
            setIsChecking(false);
        });
        return () => { isCurrent = false; };
    }, [isOpen, subject]);

    return { checks, isChecking };
};
