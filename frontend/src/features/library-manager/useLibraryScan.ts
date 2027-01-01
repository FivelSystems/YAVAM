import { usePackageContext } from '../../context/PackageContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { ScanStages } from '../../types';

export type LibraryScan =
    | { state: 'idle' }
    | { state: 'waiting' }
    | { state: 'running'; stages: ScanStages }
    | { state: 'failed'; error: string };

/** How the scan of any library is going, whether it is the open one or runs in the background. */
export const useLibraryScan = (path: string): LibraryScan => {
    const { activeLibraryPath } = useLibraryContext();
    const { loading, scanReport, scanStages, scanError, scanQueue, backgroundStages, scanFailures } = usePackageContext();
    if (path === activeLibraryPath) {
        if (scanReport?.state === 'running') return { state: 'running', stages: scanStages };
        return scanError ? { state: 'failed', error: scanError } : { state: 'idle' };
    }
    if (scanQueue.includes(path)) return path === scanQueue[0] && !loading ? { state: 'running', stages: backgroundStages } : { state: 'waiting' };
    return scanFailures[path] ? { state: 'failed', error: scanFailures[path] } : { state: 'idle' };
};
