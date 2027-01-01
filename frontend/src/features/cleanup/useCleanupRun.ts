import { useCallback, useState } from 'react';
import { cleanUpPackage, DeleteOutcome } from '../../services/recycleBin';
import { PlannedRemoval, toCleanupItem } from './cleanupFindings';

export interface SkippedFile {
    fileName: string;
    reason: string;
}

export interface CleanupProgress {
    total: number;
    current: number;
    deletedCount: number;
    deletedBytes: number;
    skipped: SkippedFile[];
    isDone: boolean;
}

const skipReason = (result: DeleteOutcome): string | null => {
    switch (result.outcome) {
        case 'deleted': return null;
        case 'alreadyMissing': return 'It was already gone.';
        case 'unsafeVolume': return 'Its drive has no Recycle Bin, and YAVAM never deletes permanently.';
        case 'error': return result.message;
    }
};

/** Removes the confirmed files one by one and keeps the progress. `onFinished` gets the paths that are gone. */
export const useCleanupRun = (libraryPath: string, onFinished: (gonePaths: Set<string>) => void) => {
    const [progress, setProgress] = useState<CleanupProgress | null>(null);

    const start = useCallback(async (removals: PlannedRemoval[]) => {
        let state: CleanupProgress = { total: removals.length, current: 0, deletedCount: 0, deletedBytes: 0, skipped: [], isDone: false };
        const gonePaths = new Set<string>();
        setProgress(state);

        for (const removal of removals) {
            const { pkg } = removal.finding;
            const result = await cleanUpPackage(toCleanupItem(removal), libraryPath);
            const reason = skipReason(result);
            const isDeleted = result.outcome === 'deleted';
            if (isDeleted || result.outcome === 'alreadyMissing') gonePaths.add(pkg.filePath);
            state = {
                ...state,
                current: state.current + 1,
                deletedCount: state.deletedCount + Number(isDeleted),
                deletedBytes: state.deletedBytes + (isDeleted ? pkg.size : 0),
                skipped: reason === null ? state.skipped : [...state.skipped, { fileName: pkg.fileName, reason }],
            };
            setProgress(state);
        }

        setProgress({ ...state, isDone: true });
        onFinished(gonePaths);
    }, [libraryPath, onFinished]);

    return { progress, start, dismiss: () => setProgress(null) };
};
