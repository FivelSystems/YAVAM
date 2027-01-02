import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { ToastItem, ToastType } from '../components/ui/Toast';

interface ToastContextType {
    toasts: ToastItem[];
    addToast: (message: string, type?: ToastType) => string;
    /** Shows a toast, replacing the one with the same id in place. */
    showToast: (toast: ToastItem) => void;
    /** Add a progress toast; returns its id so it can be updated/removed later. */
    addProgressToast: (message: string, current: number, total: number) => string;
    /** Changes a toast that is still on screen. */
    updateToast: (id: string, patch: Partial<ToastItem>) => void;
    /** Turns a progress toast into its result, and shows the result even when the toast was closed meanwhile. */
    completeProgressToast: (id: string, message: string, type: Exclude<ToastType, 'progress'>) => void;
    removeToast: (id: string) => void;
    maxToasts: number;
    setMaxToasts: (val: number) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const generateId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

/** Running work and questions are never pushed out by newer messages. */
const trimOldest = (toasts: ToastItem[], limit: number): ToastItem[] => {
    const messages = toasts.filter(toast => toast.type !== 'progress' && !toast.question);
    const surplus = new Set(messages.slice(0, Math.max(0, messages.length - limit)));
    return surplus.size > 0 ? toasts.filter(toast => !surplus.has(toast)) : toasts;
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [maxToasts, setMaxToastsState] = useState(() => parseInt(localStorage.getItem('maxToasts') || '5'));
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    const showToast = useCallback((toast: ToastItem) => {
        setToasts(previous => (previous.some(({ id }) => id === toast.id)
            ? previous.map(shown => (shown.id === toast.id ? toast : shown))
            : trimOldest([...previous, toast], maxToasts)));
    }, [maxToasts]);

    const addToast = useCallback((message: string, type: ToastType = 'info'): string => {
        const id = generateId();
        showToast({ id, message, type });
        return id;
    }, [showToast]);

    const addProgressToast = useCallback((message: string, current: number, total: number): string => {
        const id = generateId();
        showToast({ id, message, type: 'progress', progress: { current, total } });
        return id;
    }, [showToast]);

    const updateToast = useCallback((id: string, patch: Partial<ToastItem>) => {
        setToasts(previous => previous.map(toast => (toast.id === id ? { ...toast, ...patch } : toast)));
    }, []);

    const completeProgressToast = useCallback((id: string, message: string, type: Exclude<ToastType, 'progress'>) => {
        showToast({ id, message, type });
    }, [showToast]);

    const removeToast = useCallback((id: string) => {
        setToasts(previous => previous.filter(toast => toast.id !== id));
    }, []);

    const setMaxToasts = useCallback((val: number) => {
        setMaxToastsState(val);
        localStorage.setItem('maxToasts', val.toString());
    }, []);

    const value = useMemo(
        () => ({ toasts, addToast, showToast, addProgressToast, updateToast, completeProgressToast, removeToast, maxToasts, setMaxToasts }),
        [toasts, addToast, showToast, addProgressToast, updateToast, completeProgressToast, removeToast, maxToasts, setMaxToasts],
    );
    return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
};

export const useToasts = () => {
    const context = useContext(ToastContext);
    if (!context) throw new Error("useToasts must be used within ToastProvider");
    return context;
};
