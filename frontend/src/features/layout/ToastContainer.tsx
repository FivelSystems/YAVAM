import React from 'react';
import clsx from 'clsx';
import { AnimatePresence } from 'framer-motion';
import { Toast } from '../../components/ui/Toast';
import { useToasts } from '../../context/ToastContext';
import { useMenuNames } from '../../hooks/useMenuNames';

/** Messages appear beside the navigation, above the page numbers. */
export const ToastContainer: React.FC = () => {
    const { toasts, removeToast } = useToasts();
    const { hasNames } = useMenuNames();

    return (
        <div
            className={clsx(
                'fixed z-toast flex flex-col items-start pointer-events-none md:transition-[left] duration-200',
                'max-md:inset-x-3 max-md:bottom-[calc(8.5rem+env(safe-area-inset-bottom))] md:bottom-20',
                hasNames ? 'md:left-[232px]' : 'md:left-[92px]',
            )}
        >
            <AnimatePresence>
                {toasts.map(toast => (
                    <Toast key={toast.id} toast={toast} onRemove={removeToast} />
                ))}
            </AnimatePresence>
        </div>
    );
};
