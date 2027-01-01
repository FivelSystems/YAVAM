import { useCallback, useEffect, useRef, useState } from 'react';
import { hostApp, isHost, onHostEvent, request } from '../services/host';
import { ScanEvent, ScanStageProgress, ScanStages } from '../types';
import { isSamePath } from '../utils/normalizePath';
import { describeBackendError } from '../utils/passwordRules';

const NOT_STARTED: ScanStages = {
    discovery: { current: 0, total: 0, done: false },
    scanning: { current: 0, total: 0, done: false },
    analyzing: { current: 0, total: 0, done: false },
};

const startScan = (path: string) => (isHost() ? hostApp().ScanPackages(path) : request(`/api/packages?path=${encodeURIComponent(path)}`));
const cancelScan = () => (isHost() ? hostApp().CancelScan() : request('/api/scan/cancel'));

/**
 * Scans libraries that are not the open one, one after another. The host runs a single scan at a time
 * and a new one ends the old, so these wait for the open library's scan and start over after it.
 */
export const useBackgroundScans = (isOpenLibraryScanning: boolean, onScanned: (path: string) => void) => {
    const [queue, setQueue] = useState<string[]>([]);
    const [stages, setStages] = useState(NOT_STARTED);
    const [failures, setFailures] = useState<Record<string, string>>({});
    const current = queue[0];
    const isRunning = useRef(false);

    useEffect(() => {
        if (!current || isOpenLibraryScanning) return;
        let isActive = true;
        isRunning.current = true;
        setStages(NOT_STARTED);

        const finish = (failure?: string) => {
            if (!isActive) return;
            isActive = false;
            isRunning.current = false;
            if (failure) setFailures(previous => ({ ...previous, [current]: failure }));
            else onScanned(current);
            setQueue(previous => previous.filter(path => path !== current));
        };
        const listen = <T,>(name: string, react: (payload: T) => void) => onHostEvent<ScanEvent<T>>(name, event => {
            if (isActive && event && isSamePath(event.libraryPath, current)) react(event.payload);
        });
        const stopListening = [
            listen<ScanStageProgress>('scan:stage', ({ stage, ...progress }) => setStages(previous => ({ ...previous, [stage]: progress }))),
            listen('scan:complete', () => finish()),
            listen<string>('scan:error', finish),
        ];
        startScan(current)
            // The web server answers once the scan is over; the desktop app only announces it.
            .then(() => { if (!isHost()) finish(); })
            .catch((error: unknown) => finish(describeBackendError(error)));

        return () => {
            isActive = false;
            isRunning.current = false;
            stopListening.forEach(stop => stop());
        };
    }, [current, isOpenLibraryScanning]);

    const scanInBackground = useCallback((paths: string[]) => {
        setFailures(previous => Object.fromEntries(Object.entries(previous).filter(([path]) => !paths.includes(path))));
        setQueue(previous => [...previous, ...paths.filter(path => !previous.includes(path))]);
    }, []);

    const stopBackgroundScan = useCallback((path: string) => {
        if (path === current && isRunning.current) void cancelScan();
        setQueue(previous => previous.filter(queued => queued !== path));
    }, [current]);

    return { scanQueue: queue, backgroundStages: stages, scanFailures: failures, scanInBackground, stopBackgroundScan };
};
