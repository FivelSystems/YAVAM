import clsx from 'clsx';
import { CleanupKind } from '../../../types';
import { formatBytes } from '../../../utils/format';
import { CleanupSelection } from '../useCleanupSelection';
import { CLEANUP_KINDS } from '../kinds';
import { countOf } from '../../../utils/countOf';

interface KindPickerProps {
    selection: CleanupSelection;
    active: CleanupKind;
    onPick: (kind: CleanupKind) => void;
}

/** The kinds of things that could go: a column on desktop widths, a row on phones. */
export const KindPicker = ({ selection: { findings, isPicked, online }, active, onPick }: KindPickerProps) => (
    <div role="group" aria-label="What to clean up" className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-1 gap-1.5">
        {CLEANUP_KINDS.map(({ id, label, Icon, iconClass }) => {
            const found = findings.byKind[id];
            const pickedCount = found.filter(isPicked).length;
            const isKnown = id !== 'online' || online.result !== null;
            const bytes = found.reduce((sum, finding) => sum + finding.pkg.size, 0);
            return (
                <button
                    key={id}
                    onClick={() => onPick(id)}
                    aria-pressed={active === id}
                    aria-label={`${label}, ${isKnown ? `${countOf(found.length, 'file')}, ${pickedCount.toLocaleString()} picked` : 'not checked yet'}`}
                    className={clsx(
                        'relative min-w-0 flex flex-col md:flex-row items-center gap-1 md:gap-3 p-2 md:px-3 md:py-2.5 rounded-xl text-center md:text-left transition-colors',
                        active === id ? 'bg-content text-inverse' : 'bg-content/5 text-content hover:bg-content/10',
                    )}
                >
                    <Icon size={20} className={clsx('shrink-0', active !== id && iconClass)} />
                    <span className="min-w-0 max-w-full md:flex-1">
                        <span className="block truncate font-display text-xs md:text-[15px] font-medium">{label}</span>
                        <span className="hidden md:block truncate text-xs opacity-75">{!isKnown ? 'Not checked yet' : found.length === 0 ? 'Nothing found' : `${countOf(found.length, 'file')} · ${formatBytes(bytes, 1)}`}</span>
                    </span>
                    {pickedCount > 0 && (
                        <span className="max-md:absolute max-md:top-1 max-md:right-1 shrink-0 px-1.5 py-0.5 rounded-full bg-canvas/70 text-[11px] leading-4 font-semibold tabular-nums text-content">{pickedCount.toLocaleString()}</span>
                    )}
                </button>
            );
        })}
    </div>
);
