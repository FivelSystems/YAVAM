import { RefObject, useEffect } from 'react';

/** Scrolls to an element when it becomes the open one, as little as possible. */
export const useKeepInView = (ref: RefObject<HTMLElement>, isOpen: boolean) => {
    useEffect(() => {
        if (isOpen) ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }, [ref, isOpen]);
};
