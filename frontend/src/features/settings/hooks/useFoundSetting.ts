import { RefObject, useEffect } from 'react';

const MARK_MS = 2000;
const CHECK_MS = 50;
/** Long enough for the parts of a page that wait for the backend. */
const SETTLE_MS = 600;

/** Scrolls to the setting with this title, focuses it and marks it for a moment. A place that can have the focus itself keeps it from its buttons. */
export const useFoundSetting = (body: RefObject<HTMLElement>, title: string | null, onDone: () => void) => {
    useEffect(() => {
        if (!title) return;
        const start = Date.now();
        let place: HTMLElement | undefined;

        const show = () => {
            const age = Date.now() - start;
            if (age > MARK_MS) return onDone();
            const isNew = !place;
            place ??= [...(body.current?.querySelectorAll<HTMLElement>('[data-setting]') ?? [])].find(({ dataset }) => dataset.setting === title);
            if (!place) return;
            // What loads late above it would push it out of view again.
            if (isNew || age < SETTLE_MS) place.scrollIntoView?.({ block: 'center' });
            if (!isNew) return;
            place.dataset.found = '';
            (place.matches('[tabindex]') ? place : place.querySelector<HTMLElement>('button, input'))?.focus({ preventScroll: true });
        };
        show();
        const timer = setInterval(show, CHECK_MS);
        return () => {
            clearInterval(timer);
            if (place) delete place.dataset.found;
        };
    }, [body, title]);
};
