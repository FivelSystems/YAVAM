import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';

/** How long the last click of a double click in a window of Windows may take to reach the page behind it. */
const STRAY_CLICK_MS = 400;

/** Covers the page while a folder or file window of the system is open. Render `shield` somewhere that stays. */
export const useNativeWindow = () => {
    const [isOpen, setIsOpen] = useState(false);
    const during = useCallback(async <T,>(ask: () => Promise<T>): Promise<T> => {
        setIsOpen(true);
        try {
            return await ask();
        } finally {
            setTimeout(() => setIsOpen(false), STRAY_CLICK_MS);
        }
    }, []);
    const shield = isOpen && createPortal(<div data-testid="native-window-shield" className="fixed inset-0 z-[80] cursor-wait" />, document.body);
    return { isOpen, during, shield };
};
