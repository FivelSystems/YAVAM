import clsx from 'clsx';

interface ToggleProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label?: string; // Optional side label
    description?: string; // Optional description
    /** Names the switch when its visible label is outside this component. */
    ariaLabel?: string;
    /** Optional leading icon, rendered before the label (e.g. a Heart for favourites). */
    icon?: React.ReactNode;
    disabled?: boolean;
    variant?: 'primary' | 'danger'; // Green vs red
    size?: 'sm' | 'md';
}

export const Toggle = ({
    checked,
    onChange,
    label,
    description,
    ariaLabel = label,
    icon,
    disabled = false,
    variant = 'primary',
    size = 'md'
}: ToggleProps) => {

    const baseColor = variant === 'danger' ? 'bg-danger' : 'bg-go';

    // Size Mappings
    const dims = size === 'sm' ? "h-5 w-9" : "h-6 w-11";
    const dot = size === 'sm' ? "h-3.5 w-3.5" : "h-4 w-4";
    const translate = size === 'sm'
        ? (checked ? "translate-x-4" : "translate-x-0.5")
        : (checked ? "translate-x-6" : "translate-x-1");

    return (
        <div className={clsx("min-w-0 flex items-center justify-between gap-4", disabled && "opacity-50 pointer-events-none")}>
            {(icon || label || description) && (
                <div className="flex-1 flex items-center gap-2 min-w-0">
                    {icon && <span className="shrink-0 flex items-center">{icon}</span>}
                    <div className="min-w-0">
                        {label && <h4 className={clsx("text-sm font-medium", checked ? "text-content" : "text-soft")}>{label}</h4>}
                        {description && <p className="text-xs text-muted">{description}</p>}
                    </div>
                </div>
            )}

            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={ariaLabel}
                onClick={() => !disabled && onChange(!checked)}
                className={clsx(
                    "relative shrink-0 inline-flex items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                    dims,
                    (checked ? baseColor : "bg-unset"),
                    variant === 'danger' ? "focus-visible:ring-danger" : "focus-visible:ring-content"
                )}
            >
                <span className={clsx(
                    "inline-block transform rounded-full bg-white shadow transition-transform duration-300 ease-spring",
                    dot,
                    translate
                )} />
            </button>
        </div>
    );
};
