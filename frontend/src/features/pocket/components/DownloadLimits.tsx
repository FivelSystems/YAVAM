import clsx from 'clsx';
import { AlertTriangle } from 'lucide-react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { ActionPlan, DownloadLimit } from '../../../services/actions';
import { countOf } from '../../../utils/countOf';
import { isRunning } from '../planRows';

export const isOver = ({ used, limit }: DownloadLimit) => used > limit;

/** How full the download is, for every library that sets a limit. */
export const LimitMeters = ({ limits }: { limits: DownloadLimit[] }) => {
    const { nameOf } = useLibraryContext();
    return (
        <ul className="grid gap-3 text-[13px]">
            {limits.map(use => (
                <li key={use.library} className={clsx('grid gap-[7px]', isOver(use) && 'text-warning')}>
                    <span><b>{nameOf(use.library)}:</b> {use.used.toLocaleString()} of {countOf(use.limit, 'package')} per download</span>
                    <span className="h-2 rounded-full bg-content/10 overflow-hidden">
                        <span className={clsx('block h-full rounded-full', isOver(use) ? 'bg-warning' : 'bg-accent')} style={{ width: `${Math.min(100, (use.used / use.limit) * 100)}%` }} />
                    </span>
                </li>
            ))}
        </ul>
    );
};

const WayOut = ({ title, note, onClick }: { title: string; note: string; onClick: () => void }) => (
    <button onClick={onClick} className="w-full px-3.5 py-2.5 rounded-xl bg-raised text-left hover:brightness-110">
        <b className="block text-sm text-content">{title}</b>
        <small className="block text-[13px] leading-[17px] text-soft">{note}</small>
    </button>
);

interface OverLimitProps {
    plan: ActionPlan;
    isPocket: boolean;
    onSkipDependencies: () => void;
    onKeepFitting: () => void;
}

/** Says what is wrong and offers ways out, each with its result, instead of only refusing. */
export const OverLimit = ({ plan, isPocket, onSkipDependencies, onKeepFitting }: OverLimitProps) => {
    const { nameOf } = useLibraryContext();
    const running = plan.rows.filter(isRunning);
    const own = running.filter(({ parent }) => !parent);
    const dependencies = running.length - own.length;
    const fitting = own.filter(({ key }) => plan.fitting.includes(key)).length;
    const rest = own.length - fitting;
    const others = rest === 1 ? 'The other one' : `The other ${rest}`;
    return (
        <div role="alert" className="flex gap-3 p-3.5 rounded-xl bg-warning/15 text-[13px] text-soft">
            <AlertTriangle size={19} className="mt-px shrink-0 text-warning" />
            <div className="flex-1 min-w-0 grid gap-2">
                <b className="text-sm text-content">Too much for one download</b>
                <p>{plan.limits.filter(isOver).map(({ library, limit, used }) => `${nameOf(library)} allows ${countOf(limit, 'package')} at a time, and this has ${used}.`).join(' ')}</p>
                {dependencies > 0 && <WayOut title="Leave out dependencies" note={`${countOf(own.length, 'package')} instead of ${running.length}. Some may not work without them`} onClick={onSkipDependencies} />}
                {fitting > 0 && rest > 0 && (
                    <WayOut
                        title={`Only ${fitting} of the ${own.length}${dependencies > 0 ? ', with dependencies' : ''}`}
                        note={isPocket ? `${others} ${rest === 1 ? 'stays' : 'stay'} in your pocket for the next download` : `${others} ${rest === 1 ? 'is' : 'are'} left out`}
                        onClick={onKeepFitting}
                    />
                )}
                <small className="text-[13px]">Or untick packages yourself.</small>
            </div>
        </div>
    );
};
