import clsx from 'clsx';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string;
    description?: string;
    error?: string;
    rightLabel?: string; // e.g. "Sec", "px"
    fullWidth?: boolean;
}

export const Input = ({
    label,
    description,
    error,
    rightLabel,
    fullWidth = false,
    className,
    ...props
}: InputProps) => {
    return (
        <div className={clsx("space-y-1.5", fullWidth ? "w-full" : "")}>
            {(label || description) && (
                <div className="mb-2">
                    {label && <label className="block text-sm font-medium text-content">{label}</label>}
                    {description && <p className="text-xs text-muted">{description}</p>}
                </div>
            )}

            <div className="flex items-center gap-2">
                <div className="relative flex-1">
                    <input
                        {...props}
                        className={clsx(
                            "h-10 bg-canvas/70 border border-line rounded-xl px-4 text-sm text-content focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent transition-all placeholder-muted disabled:opacity-50 disabled:cursor-not-allowed",
                            error ? "border-danger focus:border-danger focus:ring-danger" : "",
                            fullWidth ? "w-full" : "w-full", // flex-1 handles width
                            className
                        )}
                    />
                </div>
                {rightLabel && (
                    <span className="text-xs text-muted font-mono whitespace-nowrap">{rightLabel}</span>
                )}
            </div>

            {error && <p className="text-xs text-danger mt-1">{error}</p>}
        </div>
    );
};
