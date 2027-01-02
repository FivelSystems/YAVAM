import { useEffect, useRef } from 'react';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useScreenContext } from '../../context/ScreenContext';
import { useToasts } from '../../context/ToastContext';
import { ScanReport } from '../../types';
import { describeScanProblem } from '../../utils/scanProgress';

const SCAN_TOAST_ID = 'scan';
/** Scans nobody asked for are only announced when they take a while. */
const UNREQUESTED_DELAY_MS = 2000;

const describeChanges = ({ added, removed, corrupt }: ScanReport): string =>
    [[added, 'new'], [removed, 'gone'], [corrupt, 'corrupt']]
        .filter(([count]) => count)
        .map(([count, word]) => `${count.toLocaleString()} ${word}`)
        .join(', ');

const describeTotal = ({ total, isFirst }: ScanReport): string =>
    `${total.toLocaleString()} ${total === 1 ? 'package' : 'packages'}${isFirst ? '' : ', nothing new'}`;

/** Announces the running scan in one toast and turns that toast into the result. */
export const useScanNotices = () => {
    const { packages, scanReport, scanSlots, scanPackages } = usePackageContext();
    const { nameOf } = useLibraryContext();
    const { setSearchQuery } = useFilterContext();
    const { screen, setScreen } = useScreenContext();
    const { showToast, removeToast } = useToasts();
    const wasAnnounced = useRef(false);

    // The page of a first scan already shows the same.
    const isToldOnPage = screen === 'library' && scanSlots.phase === 'held';
    const isRunning = scanReport?.state === 'running';

    useEffect(() => {
        if (!scanReport || !isRunning || isToldOnPage) return;
        const announce = () => {
            wasAnnounced.current = true;
            showToast({ id: SCAN_TOAST_ID, type: 'progress', isScan: true, message: `Scanning ${nameOf(scanReport.library)}` });
        };
        if (scanReport.reason === 'requested') {
            announce();
            return;
        }
        const timer = setTimeout(announce, UNREQUESTED_DELAY_MS);
        return () => clearTimeout(timer);
    }, [scanReport?.id, isRunning, isToldOnPage]);

    useEffect(() => {
        if (isRunning) {
            wasAnnounced.current = false;
            return;
        }
        const clear = () => removeToast(SCAN_TOAST_ID);
        if (!scanReport) return clear();

        const name = nameOf(scanReport.library);
        const scanAgain = () => { void scanPackages('requested'); };
        const say = (toast: Omit<Parameters<typeof showToast>[0], 'id'>) => showToast({ id: SCAN_TOAST_ID, ...toast });

        if (scanReport.state === 'stopped') {
            return say({ type: 'info', message: 'Scan stopped', note: 'What was found so far stays in the list.', actions: [{ label: 'Scan again', run: scanAgain }] });
        }
        if (scanReport.state === 'failed') {
            // Without packages the page itself explains it.
            if (packages.length === 0) return clear();
            const { title, note } = describeScanProblem(scanReport.error ?? '');
            return say({ type: 'error', message: `${name}: ${title.toLowerCase()}`, note: `${note} You still see the packages from the last scan.`, actions: [{ label: 'Try again', run: scanAgain }] });
        }
        // The action that started the scan has already said what changed.
        if (scanReport.reason === 'followup') return clear();
        // A web client knows nothing beforehand, so a quick first scan there is only the page loading.
        if (scanReport.isFirst && scanReport.reason === 'opened' && !wasAnnounced.current) return clear();

        const changes = scanReport.isFirst && !scanReport.corrupt ? '' : describeChanges(scanReport);
        if (changes) {
            const showCorrupt = () => { setScreen('library'); setSearchQuery('status:corrupt'); };
            return say({
                type: scanReport.corrupt ? 'warning' : 'success',
                message: scanReport.isFirst ? `${name} is ready` : `${name} is up to date`,
                note: changes,
                actions: scanReport.corrupt ? [{ label: 'Show corrupt', run: showCorrupt }] : undefined,
            });
        }
        if (scanReport.reason === 'requested' || scanReport.isFirst) say({ type: 'success', message: `${name} is ready`, note: describeTotal(scanReport) });
        else clear();
    }, [scanReport?.id, scanReport?.state]);
};
