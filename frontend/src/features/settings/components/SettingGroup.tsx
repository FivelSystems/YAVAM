import { ReactNode, useState } from 'react';
import clsx from 'clsx';
import { Info } from 'lucide-react';
import { motion, HTMLMotionProps } from 'framer-motion';

interface SettingGroupProps extends Omit<HTMLMotionProps<"div">, "title"> {
    title?: ReactNode;
    tooltip?: string;
    children: ReactNode;
    className?: string; // Additional classes for the container
    variant?: 'default' | 'danger' | 'info';
    action?: ReactNode; // Optional header action (button/toggle)
}

export const SettingGroup = ({
    title,
    tooltip,
    children,
    className,
    variant = 'default',
    action,
    ...props
}: SettingGroupProps) => {
    const [showTooltip, setShowTooltip] = useState(false);

    const baseStyle = "rounded-2xl p-3 space-y-1 transition-all";
    const variants = {
        default: "bg-content/5",
        danger: "bg-danger/10",
        info: "bg-accent/10",
    };

    return (
        <motion.div
            className={clsx(baseStyle, variants[variant], className)}
            {...props}
        >
            {(title || tooltip || action) && (
                <div className="flex items-center justify-between gap-4 mb-1 px-1">
                    <div className="flex-1 flex items-center gap-2">
                        {tooltip && (
                            <div
                                className="relative flex items-center"
                                onMouseEnter={() => setShowTooltip(true)}
                                onMouseLeave={() => setShowTooltip(false)}
                                onClick={() => setShowTooltip(!showTooltip)}
                            >
                                <Info
                                    size={12}
                                    className={clsx(
                                        "transition-colors cursor-help",
                                        variant === 'danger' ? "text-danger/50 hover:text-danger" : "text-muted hover:text-soft",
                                        showTooltip ? (variant === 'danger' ? "text-danger" : "text-accent-text") : ""
                                    )}
                                />
                                <div className={clsx(
                                    "absolute left-0 top-6 w-64 bg-content text-inverse text-xs font-semibold p-3 rounded-md shadow-xl z-50 pointer-events-none transition-opacity duration-200",
                                    showTooltip ? "opacity-100" : "opacity-0 invisible"
                                )}>
                                    {tooltip}
                                </div>
                            </div>
                        )}

                        {title && <h4 className={clsx(
                            "font-display text-[15px] font-medium",
                            variant === 'danger' ? "text-danger" : "text-content"
                        )}>{title}</h4>}
                    </div>
                    {action && <div>{action}</div>}
                </div>
            )}

            {/* Divider if header exists and children exist */}
            {(title || tooltip || action) && children && (
                <div className={clsx(
                    "pt-1"
                )}>
                    {children}
                </div>
            )}

            {/* If no header, just render children directly (or if header exists, they are in the divided section) */}
            {!(title || tooltip || action) && children}
        </motion.div>
    );
};
