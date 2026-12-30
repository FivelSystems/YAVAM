import { useSyncExternalStore } from 'react';

/** Complements Tailwind's `md` breakpoint. */
const PHONE_QUERY = '(max-width: 767px)';

const phoneQuery = () => (typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null);

const subscribe = (onChange: () => void) => {
    const query = phoneQuery();
    query?.addEventListener('change', onChange);
    return () => query?.removeEventListener('change', onChange);
};

/** For layouts that differ in structure between phone and desktop widths. Style-only differences belong in `md:` classes. */
export const useIsPhone = () => useSyncExternalStore(subscribe, () => phoneQuery()?.matches ?? false);
