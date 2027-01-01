import { ButtonHTMLAttributes, forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'primary' | 'secondary' | 'danger' | 'dangerFill' | 'ghost' | 'outline';
    size?: 'sm' | 'md' | 'lg' | 'icon';
    loading?: boolean;
    icon?: React.ReactNode;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
    className,
    variant = 'primary',
    size = 'md',
    loading,
    icon,
    children,
    disabled,
    ...props
}, ref) => {
    const baseStyles = "inline-flex items-center justify-center gap-2 rounded-xl font-display font-medium whitespace-nowrap transition duration-200 ease-spring focus:outline-none focus-visible:ring-2 focus-visible:ring-content focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-40 disabled:cursor-not-allowed";

    const variants = {
        primary: "bg-gloss text-accent-ink font-semibold shadow-candy enabled:hover:brightness-110 enabled:active:translate-y-[3px] enabled:active:shadow-candy-pressed",
        secondary: "bg-content/10 text-content enabled:hover:bg-content/15 enabled:active:scale-95",
        danger: "bg-danger/15 text-danger enabled:hover:bg-danger/25 enabled:active:scale-95",
        dangerFill: "bg-danger text-status-ink font-semibold shadow-candy-danger enabled:hover:brightness-110 enabled:active:translate-y-[3px] enabled:active:shadow-none",
        ghost: "text-soft enabled:hover:bg-content/10 enabled:hover:text-content enabled:active:scale-95",
        outline: "border border-line-strong text-soft enabled:hover:bg-content/10 enabled:active:scale-95"
    };

    const sizes = {
        sm: "h-8 px-3.5 text-[13px]",
        md: "h-[42px] px-[18px] text-[15px]",
        lg: "h-12 px-6 text-base",
        icon: "h-11 min-w-11 px-0 text-xs md:h-8 md:min-w-8"
    };

    return (
        <button
            ref={ref}
            className={cn(baseStyles, variants[variant], sizes[size], className)}
            disabled={disabled || loading}
            {...props}
        >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {!loading && icon && <span className="shrink-0">{icon}</span>}
            {children}
        </button>
    );
});

Button.displayName = "Button";

export { Button };
