import { useSyncExternalStore } from 'react';

const HTTP_BAD_GATEWAY = 502;
const HTTP_GATEWAY_TIMEOUT = 504;

let isReachable = true;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};

export const reportConnection = (next: boolean) => {
    if (next === isReachable) return;
    isReachable = next;
    listeners.forEach(notify => notify());
};

/** A forwarding service such as Tailscale answers in place of a computer that does not. YAVAM's own refusals are JSON. */
export const isAnsweredByYavam = ({ status, headers }: Response): boolean =>
    (status !== HTTP_BAD_GATEWAY && status !== HTTP_GATEWAY_TIMEOUT) || Boolean(headers?.get('Content-Type')?.includes('json'));

/** Whether the computer that runs YAVAM answered the last request of this device. Always true in the desktop window. */
export const useIsReachable = (): boolean => useSyncExternalStore(subscribe, () => isReachable);
