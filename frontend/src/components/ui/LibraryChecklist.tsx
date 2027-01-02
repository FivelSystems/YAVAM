import { MouseEvent } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useIsPhone } from '../../hooks/useIsPhone';

export interface LibraryOption {
    path: string;
    name: string;
    note: string;
    isDisabled: boolean;
    /** The folder, for the computer that has it. */
    title?: string;
}

interface LibraryChecklistProps {
    label: string;
    options: LibraryOption[];
    selected: string[];
    onChange: (libraries: string[]) => void;
}

/** Touch has no Ctrl key, and the keyboard, whose clicks have no detail, expects a checkbox to toggle. */
const isAdding = (event: MouseEvent<HTMLButtonElement>) =>
    event.ctrlKey || event.metaKey || event.detail === 0
    || (event.nativeEvent as PointerEvent).pointerType === 'touch'
    || Boolean((event.target as Element).closest('[data-tick]'));

/** Picks libraries. A click picks only that one; Ctrl+click, its checkbox or a tap adds or removes it. */
export const LibraryChecklist = ({ label, options, selected, onChange }: LibraryChecklistProps) => {
    const isPhone = useIsPhone();
    const pickable = options.filter(({ isDisabled }) => !isDisabled).map(({ path }) => path);
    const hasAll = pickable.every(path => selected.includes(path));
    const hint = pickable.length > 1 && !isPhone ? 'Ctrl+click to pick more than one' : '';

    const pick = (path: string, isOn: boolean, event: MouseEvent<HTMLButtonElement>) => {
        if (!isPhone && !isAdding(event)) onChange([path]);
        else onChange(isOn ? selected.filter(other => other !== path) : [...selected, path]);
    };

    return (
        <div role="group" aria-label={label} className="grid grid-cols-1 gap-1.5">
            <div className="flex items-center justify-between px-1.5 text-sm font-semibold text-content">
                <span>{label}</span>
                {pickable.length > 1 && <button type="button" className="text-[13px] text-accent-text hover:underline" onClick={() => onChange(hasAll ? [] : pickable)}>{hasAll ? 'None' : 'All'}</button>}
            </div>
            {options.map(({ path, name, note, isDisabled, title }) => {
                const isOn = selected.includes(path) && !isDisabled;
                return (
                    <button
                        key={path}
                        type="button"
                        role="checkbox"
                        aria-checked={isOn}
                        disabled={isDisabled}
                        title={[title, !isDisabled && hint].filter(Boolean).join('\n') || undefined}
                        onClick={event => pick(path, isOn, event)}
                        className={clsx(
                            'flex items-center gap-3 min-h-[46px] px-3 py-1.5 rounded-xl bg-raised text-left enabled:hover:brightness-110 disabled:opacity-50 md:[@media(max-height:819px)]:min-h-[38px] md:[@media(max-height:819px)]:py-0.5',
                            isOn && 'shadow-[inset_0_0_0_1.5px_var(--accent)]',
                        )}
                    >
                        <span data-tick aria-hidden="true" className={clsx('w-[22px] h-[22px] shrink-0 grid place-items-center rounded-md', isOn ? 'bg-accent text-accent-ink' : 'border-2 border-line-strong')}>{isOn && <Check size={14} strokeWidth={3} />}</span>
                        <span className="flex-1 min-w-0">
                            <b className="block truncate text-sm leading-[19px] font-semibold text-content">{name}</b>
                            <small className="block text-xs leading-4 text-soft">{note}</small>
                        </span>
                    </button>
                );
            })}
        </div>
    );
};
