import { Square } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PercentRing } from '../../components/ui/PercentRing';
import { ScanStages } from '../../types';
import { describeScanStep, scanPercent } from '../../utils/scanProgress';

interface ScanHoldNoticeProps {
    stages: ScanStages;
    name: string;
    onStop: () => void;
}

/** Stands in for the grid while a cold scan is still enumerating the library. */
export const ScanHoldNotice = ({ stages, name, onStop }: ScanHoldNoticeProps) => {
    const percent = scanPercent(stages);
    return (
        <div role="status" className="h-full flex flex-col items-center justify-center gap-3 p-4 text-center">
            <PercentRing percent={percent} className="scale-150 mb-5">{percent}<small className="text-[9px] text-soft">%</small></PercentRing>
            <h2 className="text-2xl font-semibold text-content">Looking through {name}</h2>
            <p className="text-sm font-semibold text-soft tabular-nums">{describeScanStep(stages)}</p>
            <p className="max-w-md text-sm text-soft">Your packages appear here as soon as all files are found. You can use them while YAVAM reads the rest.</p>
            <Button variant="secondary" className="mt-2" icon={<Square size={12} fill="currentColor" />} onClick={onStop}>Stop</Button>
        </div>
    );
};

interface ScanPendingNoticeProps {
    count: number;
}

/** Tells the user matching packages are waiting for the scan to finish so visible cards stay put. */
export const ScanPendingNotice = ({ count }: ScanPendingNoticeProps) => {
    if (count === 0) return null;
    const noun = count === 1 ? 'package' : 'packages';
    return (
        <div role="status" className="shrink-0 self-center mb-1 px-4 py-1.5 rounded-xl text-xs font-semibold text-soft bg-content/10">
            {count.toLocaleString()} more {noun} will appear when the scan finishes.
        </div>
    );
};
