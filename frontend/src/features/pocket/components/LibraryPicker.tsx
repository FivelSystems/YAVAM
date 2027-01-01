import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { useLibraryAccess } from '../../../hooks/useLibraryAccess';
import { ActionPlan, PlanRow } from '../../../services/actions';
import { isHost } from '../../../services/host';
import { Content, contentId } from '../pocketContent';

interface LibraryPickerProps {
    label: string;
    look: ActionPlan;
    content: Content;
    selected: string[];
    onChange: (libraries: string[]) => void;
    /** A library without any of the packages can be picked, as when installing. */
    allowsEmpty: boolean;
}

const pickedIn = (rows: PlanRow[], content: Content, library: string) => {
    const ids = new Set(content.map(contentId));
    return rows.filter(({ copies }) => copies.some(copy => copy.library === library && ids.has(contentId(copy.filePath)))).length;
};

/** Picks libraries, showing how many of the packages each one holds. Shared by every action. */
export const LibraryPicker = ({ label, look, content, selected, onChange, allowsEmpty }: LibraryPickerProps) => {
    const { libraries, activeLibraryPath, isMixed, nameOf } = useLibraryContext();
    const { canEdit, isLocked } = useLibraryAccess();
    const total = look.rows.length;

    const describe = (path: string) => {
        const held = look.presence[path] ?? 0;
        if (isLocked(path)) return { note: 'Locked', isDisabled: true };
        if (!canEdit(path)) return { note: 'No changes from this device', isDisabled: true };
        if (allowsEmpty) {
            return { note: held === 0 ? 'Not here yet' : total === 1 ? 'Already here' : `${held} of ${total} already here`, isDisabled: held === total };
        }
        const picked = pickedIn(look.rows, content, path);
        if (total > 1 && picked > 0 && picked < held) return { note: `${picked} picked, ${held - picked} more here`, isDisabled: false };
        // Corrupt files are not counted as held, but they can still be deleted where they are.
        const here = Math.max(held, picked);
        return { note: here === 0 ? 'Not here' : total === 1 ? 'Here' : `${here} of ${total} here`, isDisabled: here === 0 };
    };

    const options = libraries.map(path => ({ path, ...describe(path) }));
    const pickable = options.filter(({ isDisabled }) => !isDisabled).map(({ path }) => path);
    const hasAll = pickable.every(path => selected.includes(path));

    return (
        <div role="group" aria-label={label} className="grid gap-1.5">
            <div className="flex items-center justify-between px-1.5 text-sm font-semibold text-content">
                <span>{label}</span>
                {pickable.length > 1 && <button className="text-[13px] text-accent-text hover:underline" onClick={() => onChange(hasAll ? [] : pickable)}>{hasAll ? 'None' : 'All'}</button>}
            </div>
            {options.map(({ path, note, isDisabled }) => {
                const isOn = selected.includes(path) && !isDisabled;
                return (
                    <button
                        key={path}
                        role="checkbox"
                        aria-checked={isOn}
                        disabled={isDisabled}
                        title={isHost() ? path : undefined}
                        onClick={() => onChange(isOn ? selected.filter(other => other !== path) : [...selected, path])}
                        className={clsx(
                            'flex items-center gap-3 min-h-[46px] px-3 py-1.5 rounded-xl bg-raised text-left enabled:hover:brightness-110 disabled:opacity-50 md:[@media(max-height:819px)]:min-h-[38px] md:[@media(max-height:819px)]:py-0.5',
                            isOn && 'shadow-[inset_0_0_0_1.5px_var(--accent)]',
                        )}
                    >
                        <span aria-hidden="true" className={clsx('w-[22px] h-[22px] shrink-0 grid place-items-center rounded-md', isOn ? 'bg-accent text-accent-ink' : 'border-2 border-line-strong')}>{isOn && <Check size={14} strokeWidth={3} />}</span>
                        <span className="flex-1 min-w-0">
                            <b className="block truncate text-sm leading-[19px] font-semibold text-content">{nameOf(path)}</b>
                            <small className="block text-xs leading-4 text-soft">{path === activeLibraryPath && !isMixed && 'Open now · '}{note}</small>
                        </span>
                    </button>
                );
            })}
        </div>
    );
};
