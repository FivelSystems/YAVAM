import clsx from 'clsx';
import { CleanupKind } from '../../../types';
import { formatBytes } from '../../../utils/format';
import { CleanupSelection } from '../useCleanupSelection';
import { CLEANUP_KINDS, countOf } from '../kinds';

interface KindPickerProps {
    selection: CleanupSelection;
    active: CleanupKind;
    onPick: (kind: CleanupKind) => void;
}

/** The kinds of things that could go: a column on desktop widths, a row on phones. */
export const KindPicker = ({ selection: { findings, isPicked }, active, onPick }: KindPickerProps) => (
    <div role="group" aria-label="What to clean up" className="flex md:flex-col gap-1.5">
        {CLEANUP_KINDS.map(({ id, label, Icon, iconClass }) => {
            const found = findings.byKind[id];
            const pickedCount = found.filter(isPicked).length;
            const bytes = found.reduce((sum, finding) => sum + finding.pkg.size, 0);
            return (
                <button
                    key={id}
                    onClick={() => onPick(id)}
                    aria-pressed={active === id}
                    aria-label={`${label}, ${countOf(found.length, 'file')}, ${pickedCount.toLocaleString()} picked`}
                    className={clsx(
                        'relative min-w-0 flex-1 md:flex-none flex flex-col md:flex-row items-center gap-1 md:gap-3 p-2 md:px-3 md:py-2.5 rounded-lg border text-center md:text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400',
                        active === id ? 'bg-blue-600/20 border-blue-500/60' : 'bg-gray-800 border-gray-700 hover:bg-gray-700',
                    )}
                >
                    <Icon size={20} className={clsx('shrink-0', iconClass)} />
                    <span className="min-w-0 max-w-full md:flex-1">
                        <span className="block truncate text-xs md:text-sm font-medium text-gray-200">{label}</span>
                        <span className="hidden md:block truncate text-xs text-gray-500">{found.length === 0 ? 'Nothing found' : `${countOf(found.length, 'file')} · ${formatBytes(bytes, 1)}`}</span>
                    </span>
                    {pickedCount > 0 && (
                        <span className="max-md:absolute max-md:top-1 max-md:right-1 shrink-0 px-1.5 py-0.5 rounded-full bg-gray-950/70 text-[11px] leading-4 font-semibold tabular-nums text-gray-200">{pickedCount.toLocaleString()}</span>
                    )}
                </button>
            );
        })}
    </div>
);
