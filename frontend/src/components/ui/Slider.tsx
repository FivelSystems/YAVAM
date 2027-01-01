import clsx from 'clsx';

interface SliderProps {
    min: number;
    max: number;
    step?: number;
    value: number;
    onChange: (val: number) => void;
    label?: string; // e.g. "100px" or "50%"
    className?: string;
    disabled?: boolean;
    ariaLabel?: string;
}

export const Slider = ({
    min,
    max,
    step = 1,
    value,
    onChange,
    label,
    className,
    disabled = false,
    ariaLabel
}: SliderProps) => {
    return (
        <div className={clsx("flex items-center gap-4 w-full", className)}>
            <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => onChange(parseInt(e.target.value))}
                disabled={disabled}
                aria-label={ariaLabel}
                className={clsx(
                    "flex-1 h-2 rounded-lg appearance-none cursor-pointer accent-accent transition-all",
                    disabled ? "bg-surface cursor-not-allowed accent-muted" : "bg-raised"
                )}
            />
            {label && (
                <span className={clsx(
                    "text-xs font-mono text-right w-12",
                    disabled ? "text-muted" : "text-soft"
                )}>
                    {label}
                </span>
            )}
        </div>
    );
};
