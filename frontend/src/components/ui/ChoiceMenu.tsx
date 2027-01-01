import { useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, LucideIcon } from 'lucide-react';
import { Popover } from './Popover';

export interface Choice<T extends string> {
    id: T;
    label: string;
    Icon: LucideIcon;
}

interface ChoiceMenuProps<T extends string> {
    /** What is chosen here, such as "Sort". */
    title: string;
    Icon: LucideIcon;
    choices: Choice<T>[];
    value: T;
    onChange: (id: T) => void;
}

/** A toolbar button that shows the current choice and drops down the others. */
export const ChoiceMenu = <T extends string>({ title, Icon, choices, value, onChange }: ChoiceMenuProps<T>) => {
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const current = choices.find(({ id }) => id === value)?.label ?? title;

    return (
        <div className="relative shrink-0">
            <button
                ref={triggerRef}
                onClick={() => setIsOpen(!isOpen)}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={`${title}, now ${current}`}
                title={`${title}: ${current}`}
                className="h-10 px-3.5 inline-flex items-center gap-2 rounded-xl font-display font-medium text-sm text-soft hover:text-content hover:bg-content/10 transition-colors"
            >
                <Icon size={17} />
                <span className="hidden min-[1280px]:inline whitespace-nowrap">{current}</span>
            </button>
            <Popover isOpen={isOpen} title={title} onClose={() => setIsOpen(false)} triggerRef={triggerRef} align="right" className="w-52">
                <div className="p-2 max-md:pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
                    {choices.map(({ id, label, Icon: ChoiceIcon }) => (
                        <button
                            key={id}
                            aria-pressed={value === id}
                            onClick={() => { onChange(id); setIsOpen(false); }}
                            className={clsx(
                                'w-full h-12 md:h-9 px-3 flex items-center gap-2.5 rounded-lg text-sm font-semibold text-left transition-colors',
                                value === id ? 'text-accent-text bg-accent/15' : 'text-soft hover:bg-content/10 hover:text-content',
                            )}
                        >
                            <ChoiceIcon size={15} />
                            <span className="flex-1">{label}</span>
                            {value === id && <Check size={15} />}
                        </button>
                    ))}
                </div>
            </Popover>
        </div>
    );
};
