import { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, HTMLMotionProps } from 'framer-motion';
import { CloseButton } from './CloseButton';
import clsx from 'clsx';
import { LucideIcon } from 'lucide-react';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';
export type ModalTone = 'accent' | 'warning' | 'danger';

const iconClasses: Record<ModalTone, string> = {
    accent: 'bg-accent/15 text-accent-text',
    warning: 'bg-warning/15 text-warning',
    danger: 'bg-danger/15 text-danger',
};

interface ModalProps extends Omit<HTMLMotionProps<"div">, "title"> {
    isOpen: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    Icon?: LucideIcon;
    /** Colours the icon, for windows that warn. */
    tone?: ModalTone;
    description?: string;
    size?: ModalSize;
    showCloseButton?: boolean;
    /** A click beside the window or Escape does not close it. */
    isPersistent?: boolean;
    /** The content brings its own padding and scrolling. */
    isFlush?: boolean;
    children: React.ReactNode;
    footer?: React.ReactNode;
    /** Shown beside the close button. */
    headerActions?: React.ReactNode;
}

const sizeClasses: Record<ModalSize, string> = {
    sm: 'max-w-sm',
    md: 'max-w-[460px]',
    lg: 'max-w-[620px]',
    xl: 'max-w-4xl',
    full: 'w-screen h-[100dvh] rounded-none md:w-[95vw] md:h-[90vh] md:max-w-7xl md:max-h-[900px] md:rounded-3xl', // Mobile: Fullscreen, Desktop: Large Modal
};

/** The open windows, the topmost last. */
const openWindows: string[] = [];

const Modal = ({
    isOpen,
    onClose,
    title,
    Icon,
    tone = 'accent',
    description,
    size = 'md',
    showCloseButton = true,
    isPersistent = false,
    isFlush = false,
    children,
    footer,
    headerActions,
    className,
    ...props
}: ModalProps) => {
    const titleId = useId();

    // Lock body scroll
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        openWindows.push(titleId);
        return () => { openWindows.splice(openWindows.indexOf(titleId), 1); };
    }, [isOpen, titleId]);

    // Close on Escape
    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            // A menu, sheet or other window above this one closes first.
            const isOnTop = openWindows[openWindows.length - 1] === titleId;
            if (e.key === 'Escape' && !e.defaultPrevented && !isPersistent && isOnTop) onClose();
        };
        if (isOpen) window.addEventListener('keydown', handleEscape);
        return () => window.removeEventListener('keydown', handleEscape);
    }, [isOpen, isPersistent, onClose, titleId]);

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <div className={clsx(
                    "fixed inset-0 z-50 flex items-center justify-center",
                    size === 'full' ? "p-0 md:p-4" : "p-4"
                )}>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={isPersistent ? undefined : onClose}
                        className="fixed inset-0 bg-shade/70 backdrop-blur-sm"
                    />

                    {/* Modal Content */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={title ? titleId : undefined}
                        className={clsx(
                            "bg-surface shadow-floating overflow-hidden flex flex-col relative z-50 w-full",
                            size === 'full' ? sizeClasses.full : `rounded-3xl max-h-[90vh] ${sizeClasses[size]}`,
                            className
                        )}
                        {...props}
                    >
                        {/* Header */}
                        {(title || showCloseButton) && (
                            <div className="flex items-center justify-between px-5 sm:px-7 pt-5 pb-3 shrink-0">
                                {Icon && <span aria-hidden="true" className={clsx('w-[38px] h-[38px] mr-3 shrink-0 grid place-items-center rounded-full', iconClasses[tone])}><Icon size={20} /></span>}
                                {title && (
                                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                        <h2 id={titleId} className={clsx('font-semibold text-content', size === 'full' ? 'text-2xl' : 'text-xl')}>{title}</h2>
                                        {description && <p className="text-sm text-soft mt-1">{description}</p>}
                                    </div>
                                )}
                                {headerActions && <div className="shrink-0 flex items-center gap-4 mx-3">{headerActions}</div>}
                                {showCloseButton && (
                                    <CloseButton onClick={onClose} className="ml-auto shrink-0 -mr-2" />
                                )}
                            </div>
                        )}

                        {/* Scrollable Content */}
                        <div className={clsx(
                            "flex-1 min-h-0",
                            !isFlush && "overflow-y-auto custom-scrollbar",
                            !isFlush && size !== 'full' && "px-5 sm:px-7 py-4"
                        )}>
                            {children}
                        </div>

                        {/* Footer */}
                        {footer && (
                            <div className="px-5 sm:px-7 py-4 border-t border-line/60 shrink-0 flex flex-wrap items-center justify-end gap-3">
                                {footer}
                            </div>
                        )}
                    </motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default Modal;
