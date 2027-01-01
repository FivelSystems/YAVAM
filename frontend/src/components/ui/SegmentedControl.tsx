import clsx from 'clsx';

interface SegmentedControlProps<T extends string> {
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    ariaLabel: string;
    /** Fills the width, with equal shares. */
    isWide?: boolean;
}

/** A few choices side by side, of which exactly one is active. */
export const SegmentedControl = <T extends string>({ options, value, onChange, ariaLabel, isWide = false }: SegmentedControlProps<T>) => (
    <div role="group" aria-label={ariaLabel} className={clsx('gap-0.5 p-1 rounded-xl bg-content/5', isWide ? 'flex' : 'inline-flex')}>
        {options.map(option => (
            <button
                key={option.value}
                type="button"
                onClick={() => onChange(option.value)}
                aria-pressed={option.value === value}
                className={clsx(
                    'rounded-lg text-sm font-semibold transition-colors',
                    isWide ? 'flex-1 min-h-9 px-1.5' : 'h-8 px-4',
                    option.value === value ? 'bg-accent text-accent-ink' : 'text-soft hover:text-content',
                )}
            >
                {option.label}
            </button>
        ))}
    </div>
);
