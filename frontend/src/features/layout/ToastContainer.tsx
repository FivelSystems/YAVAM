import clsx from 'clsx';
import { AnimatePresence } from 'framer-motion';
import { Toast, ToastBody } from '../../components/ui/Toast';
import { useToasts } from '../../context/ToastContext';
import { useMenuNames } from '../../hooks/useMenuNames';
import { ScanToastBody } from './ScanToast';

/** Messages appear beside the navigation, above the page numbers and the selection bar. */
export const ToastContainer = () => {
    const { toasts, removeToast } = useToasts();
    const { hasNames } = useMenuNames();

    return (
        <div
            aria-live="polite"
            className={clsx(
                'fixed z-toast flex flex-col items-start gap-3.5 pointer-events-none md:transition-[left] duration-200',
                'max-md:left-6 max-md:right-3 max-md:bottom-[calc(8.5rem+env(safe-area-inset-bottom))] md:bottom-20',
                '[body:has([role=toolbar])_&]:max-md:bottom-[calc(12.5rem+env(safe-area-inset-bottom))] [body:has([role=toolbar])_&]:md:bottom-36',
                hasNames ? 'md:left-[246px]' : 'md:left-[106px]',
            )}
        >
            <AnimatePresence initial={false}>
                {toasts.map(toast => {
                    const Body = toast.isScan ? ScanToastBody : ToastBody;
                    return <Toast key={toast.id} toast={toast} onRemove={removeToast}><Body toast={toast} onRemove={removeToast} /></Toast>;
                })}
            </AnimatePresence>
        </div>
    );
};
