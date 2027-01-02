import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';

/** How long the last click of a double click in a window of Windows may take to reach the page behind it. */
const STRAY_CLICK_MS = 400;

/**
 * Covers the page while a folder or file window of the system is open. Render `shield` somewhere that stays.
 * It says what YAVAM waits for, because a sleeping drive can hold that window back for seconds.
 */
export const useNativeWindow = (kind: 'folder' | 'file') => {
    const [isOpen, setIsOpen] = useState(false);
    const [isWaiting, setIsWaiting] = useState(false);
    const during = useCallback(async <T,>(ask: () => Promise<T>): Promise<T> => {
        setIsOpen(true);
        setIsWaiting(true);
        try {
            return await ask();
        } finally {
            setIsWaiting(false);
            setTimeout(() => setIsOpen(false), STRAY_CLICK_MS);
        }
    }, []);
    const shield = isOpen && createPortal(
        <div data-testid="native-window-shield" className="fixed inset-0 z-[80] cursor-wait grid place-content-center">
            {isWaiting && (
                <p role="status" className="flex items-center gap-2.5 rounded-xl border border-line-strong bg-float px-4 py-3 text-sm text-content shadow-lg">
                    <Loader2 size={16} className="animate-spin text-accent-text" />Waiting for the {kind} window…
                </p>
            )}
        </div>,
        document.body,
    );
    return { isOpen, during, shield };
};
