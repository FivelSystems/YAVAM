import { ReactNode } from 'react';
import clsx from 'clsx';
import { AnimatePresence } from 'framer-motion';
import { Toast, ToastBody } from '../../components/ui/Toast';
import { useToasts } from '../../context/ToastContext';
import { useMenuNames } from '../../hooks/useMenuNames';
import { ScanToastBody } from './ScanToast';

/** Messages, and below them the running work given as children, appear beside the navigation, above the page numbers and the selection bar. */
export const ToastContainer = ({ children }: { children?: ReactNode }) => {
    const { toasts, removeToast } = useToasts();
    const { hasNames } = useMenuNames();

    return (
        <div
            aria-live="polite"
            className={clsx(
                'fixed z-toast flex flex-col items-start gap-3.5 pointer-events-none md:transition-[left] duration-200',
                'max-md:left-6 max-md:right-3 max-md:bottom-[calc(8.5rem+env(safe-area-inset-bottom))] md:bottom-20',
                '[body:has([role=toolbar])_&]:max-md:bottom-[calc(12.5rem+env(safe-area-inset-bottom))] [body:has([role=toolbar])_&]:md:bottom-36',
                // Cleanup has its choices at the left, so there they lie over the pictures.
                '[body:has(main[aria-label=Cleanup])_&]:md:!left-auto [body:has(main[aria-label=Cleanup])_&]:md:right-[30px] [body:has(main[aria-label=Cleanup])_&]:md:bottom-[92px] [body:has(main[aria-label=Cleanup])_&]:md:items-end',
                hasNames ? 'md:left-[246px]' : 'md:left-[106px]',
            )}
        >
            <AnimatePresence initial={false}>
                {toasts.map(toast => {
                    const Body = toast.isScan ? ScanToastBody : ToastBody;
                    return <Toast key={toast.id} toast={toast} onRemove={removeToast}><Body toast={toast} onRemove={removeToast} /></Toast>;
                })}
            </AnimatePresence>
            {/* A dialog already has all the attention, and its buttons are where this would be. */}
            <div className="contents [body:has([aria-modal=true])_&]:hidden">{children}</div>
        </div>
    );
};
