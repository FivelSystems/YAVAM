import { AlertTriangle, RefreshCw, Square } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { PercentRing } from '../../../components/ui/PercentRing';
import { usePackageContext } from '../../../context/PackageContext';
import { LibrarySummary } from '../../../services/libraries';
import { countOf } from '../../../utils/countOf';
import { formatBytes } from '../../../utils/format';
import { describeScanProblem, describeScanStep, scanPercent } from '../../../utils/scanProgress';
import { useLibraryScan } from '../useLibraryScan';

/** The second line of a library in the list. */
export const LibraryStatus = ({ path, summary }: { path: string; summary?: LibrarySummary }) => {
    const scan = useLibraryScan(path);
    if (scan.state === 'waiting') return <>Scans next</>;
    if (scan.state === 'running') return <>Scanning, {scanPercent(scan.stages)}%</>;
    if (scan.state === 'failed') return <span className="font-semibold text-warning">{describeScanProblem(scan.error).title}</span>;
    return <>{summary ? countOf(summary.count, 'package') : ' '}</>;
};

const describeLastScan = (lastScannedAt: number): string => {
    if (!lastScannedAt) return 'Not scanned yet';
    const date = new Date(lastScannedAt * 1000);
    const isToday = date.toDateString() === new Date().toDateString();
    const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return isToday ? `Scanned today at ${time}` : `Scanned on ${date.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}`;
};

interface ScanLineProps {
    path: string;
    summary?: LibrarySummary;
    lastScannedAt: number;
}

/** How much a library holds, and its scan: idle, running or failed. */
export const ScanLine = ({ path, summary, lastScannedAt }: ScanLineProps) => {
    const { scanLibrary, stopScanOf } = usePackageContext();
    const scan = useLibraryScan(path);
    const isBusy = scan.state === 'running' || scan.state === 'waiting';
    const problem = scan.state === 'failed' ? describeScanProblem(scan.error) : null;
    const percent = scan.state === 'running' ? scanPercent(scan.stages) : 0;
    const title = scan.state === 'running' ? 'Scanning'
        : scan.state === 'waiting' ? 'Up next'
        : problem?.title ?? (summary ? `${countOf(summary.count, 'package')}, ${formatBytes(summary.bytes, 1)}` : 'Counting…');
    const note = scan.state === 'running' ? describeScanStep(scan.stages)
        : scan.state === 'waiting' ? 'Waits for the running scan'
        : problem?.note ?? `${summary?.corrupt ? `${countOf(summary.corrupt, 'corrupt package')}. ` : ''}${describeLastScan(lastScannedAt)}`;

    return (
        <div className="flex items-center gap-3.5 min-h-11">
            {isBusy && <PercentRing percent={percent}>{percent}<small className="text-[9px] text-soft">%</small></PercentRing>}
            {problem && <AlertTriangle size={20} className="shrink-0 text-warning" />}
            <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-content">{title}</p>
                <p className="text-[13px] leading-[18px] text-soft">{note}</p>
            </div>
            {isBusy
                ? <Button variant="secondary" icon={<Square size={12} fill="currentColor" />} onClick={() => stopScanOf(path)}>Stop</Button>
                : <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={() => scanLibrary(path)}>{problem ? 'Try again' : 'Scan again'}</Button>}
        </div>
    );
};
