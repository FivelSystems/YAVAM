import { useEffect, useRef } from 'react';
import { useLibraryContext } from '../../context/LibraryContext';
import { useToasts } from '../../context/ToastContext';
import { EVENTS_MISSED, onHostEvent } from '../../services/host';
import { ScanEvent, ScanStages } from '../../types';
import { SCAN_STEPS, currentStep, scanPercent } from '../../utils/scanProgress';

/** What the host tells about a scan that this window did not ask for. */
interface ScanNews {
    stage?: keyof ScanStages;
    percent: number;
    isOver: boolean;
    hasFailed: boolean;
}

/** Short scans are not worth a message. */
const QUIET_MS = 2000;

const stagesAt = (running: keyof ScanStages, percent: number): ScanStages => {
    const order: (keyof ScanStages)[] = ['discovery', 'scanning', 'analyzing'];
    const at = (stage: keyof ScanStages) => ({ current: percent, total: 100, done: order.indexOf(stage) < order.indexOf(running) });
    return { discovery: at('discovery'), scanning: at('scanning'), analyzing: at('analyzing') };
};

/** Announces scans that the computer or another device started. */
export const useRemoteScanNotices = () => {
    const { nameOf } = useLibraryContext();
    const { showToast, updateToast, removeToast } = useToasts();
    const nameRef = useRef(nameOf);
    nameRef.current = nameOf;

    useEffect(() => {
        const started = new Map<string, number>();
        const announced = new Set<string>();
        const idOf = (library: string) => `scan-elsewhere:${library}`;

        const stopListening = onHostEvent<ScanEvent<ScanNews>>('library:reading', ({ libraryPath, payload }) => {
            const id = idOf(libraryPath);
            if (payload.isOver) {
                started.delete(libraryPath);
                if (!announced.delete(libraryPath)) return;
                if (payload.hasFailed) removeToast(id);
                else showToast({ id, type: 'success', message: `${nameRef.current(libraryPath)} is up to date` });
                return;
            }
            if (!started.has(libraryPath)) started.set(libraryPath, Date.now());
            if (!payload.stage || Date.now() - started.get(libraryPath)! < QUIET_MS) return;

            const stages = stagesAt(payload.stage, payload.percent);
            const shown = { note: `${SCAN_STEPS[currentStep(stages)]}, started on another device`, progress: { current: scanPercent(stages), total: 100 } };
            // Once closed by hand it stays closed until the end.
            if (announced.has(libraryPath)) return updateToast(id, shown);
            announced.add(libraryPath);
            showToast({ id, type: 'progress', message: `Scanning ${nameRef.current(libraryPath)}`, ...shown });
        });
        // The end may be among the lost events. If the scan still runs, its next event shows it again.
        const stopCatchingUp = onHostEvent(EVENTS_MISSED, () => {
            announced.forEach(library => removeToast(idOf(library)));
            announced.clear();
        });
        return () => { stopListening(); stopCatchingUp(); };
    }, [showToast, updateToast, removeToast]);
};
