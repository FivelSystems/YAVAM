import clsx from 'clsx';

interface SegmentedControlProps<T extends string> {
    options: readonly { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
    ariaLabel: string;
}

/** A few choices side by side, of which exactly one is active. */
export const SegmentedControl = <T extends string>({ options, value, onChange, ariaLabel }: SegmentedControlProps<T>) => (
    <div role="group" aria-label={ariaLabel} className="inline-flex gap-0.5 p-1 rounded-xl bg-content/5">
        {options.map(option => (
            <button
                key={option.value}
                onClick={() => onChange(option.value)}
                aria-pressed={option.value === value}
                className={clsx(
                    'h-8 px-4 rounded-xl text-sm font-semibold transition-colors',
                    option.value === value ? 'bg-accent text-accent-ink' : 'text-soft hover:text-content',
                )}
            >
                {option.label}
            </button>
        ))}
    </div>
);
