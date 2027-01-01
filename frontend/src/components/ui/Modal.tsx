import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, HTMLMotionProps } from 'framer-motion';
import { X } from 'lucide-react';
import clsx from 'clsx';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

interface ModalProps extends Omit<HTMLMotionProps<"div">, "title"> {
    isOpen: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    description?: string;
    size?: ModalSize;
    showCloseButton?: boolean;
    children: React.ReactNode;
    footer?: React.ReactNode;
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
    children,
    footer,
    className,
    ...props
}: ModalProps) => {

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
            if (e.key === 'Escape') onClose();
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
                                    <div>
                                        <h2 className="text-2xl font-semibold text-content">{title}</h2>
                                        {description && <p className="text-sm text-soft mt-1">{description}</p>}
                                    </div>
                                )}
                                {showCloseButton && (
                                    <button
                                        onClick={onClose}
                                        aria-label="Close"
                                        className="w-9 h-9 ml-auto shrink-0 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10 transition duration-200 ease-spring hover:scale-110 -mr-2"
                                    >
                                        <X size={20} />
                                    </button>
                                )}
                            </div>
                        )}

                        {/* Scrollable Content */}
                        <div className={clsx(
                            "flex-1 overflow-y-auto custom-scrollbar",
                            size === 'full' ? "p-0" : "px-5 sm:px-7 py-4"
                        )}>
                            {children}
                        </div>

                        {/* Footer */}
                        {footer && (
                            <div className="px-5 sm:px-7 py-4 border-t border-line/60 shrink-0 flex items-center justify-end gap-3">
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
