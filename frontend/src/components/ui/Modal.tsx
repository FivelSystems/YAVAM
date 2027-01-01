import { useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, HTMLMotionProps } from 'framer-motion';
import { CloseButton } from './CloseButton';
import clsx from 'clsx';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

interface ModalProps extends Omit<HTMLMotionProps<"div">, "title"> {
    isOpen: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    description?: string;
    size?: ModalSize;
    showCloseButton?: boolean;
    /** The content brings its own padding and scrolling. */
    isFlush?: boolean;
    children: React.ReactNode;
    footer?: React.ReactNode;
    /** Shown beside the close button. */
    headerActions?: React.ReactNode;
}

const sizeClasses: Record<ModalSize, string> = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'w-screen h-[100dvh] rounded-none md:w-[95vw] md:h-[90vh] md:max-w-7xl md:max-h-[900px] md:rounded-3xl', // Mobile: Fullscreen, Desktop: Large Modal
};

const Modal = ({
    isOpen,
    onClose,
    title,
    description,
    size = 'md',
    showCloseButton = true,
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

    // Close on Escape
    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            // A menu or sheet above this window closes first.
            if (e.key === 'Escape' && !e.defaultPrevented) onClose();
        };
        if (isOpen) window.addEventListener('keydown', handleEscape);
        return () => window.removeEventListener('keydown', handleEscape);
    }, [isOpen, onClose]);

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
                        onClick={onClose}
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
                                {title && (
                                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                        <h2 id={titleId} className="text-2xl font-semibold text-content">{title}</h2>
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
