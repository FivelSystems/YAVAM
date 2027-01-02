import { fetchWithAuth } from './api';
import { getStoredToken } from './auth';

const HTTP_UNAUTHORIZED = 401;

/** A request the web server refused. `code` tells refusals with the same status apart. */
export class HostError extends Error {
    constructor(message: string, readonly status: number, readonly code = '') {
        super(message);
        this.name = 'HostError';
    }
}

/** True in the desktop window, which is never limited; false in the browser of another device. */
export const isHost = (): boolean => Boolean(window.go?.main?.App);

/** The methods of the desktop app. Only valid while {@link isHost} is true. */
export const hostApp = () => window.go.main.App;

/** Asks the web server, with GET unless there is a body. */
export async function request<T>(url: string, body?: unknown): Promise<T> {
    const response = await fetchWithAuth(url, body === undefined ? {} : {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const answer = await response.json().catch(() => null);
    if (response.status === HTTP_UNAUTHORIZED && !getStoredToken()) throw new HostError('Sign in on this device first', response.status);
    if (!response.ok || answer?.success === false) {
        throw new HostError(answer?.message || answer?.error || `Request failed (HTTP ${response.status})`, response.status, answer?.code);
    }
    return answer as T;
}

/** Events got lost, because the connection was slow or gone for a while. */
export const EVENTS_MISSED = 'events:missed';

/** Calls back when one of the events says that something changed, and when events were lost that could have said so. */
export function onHostChange(names: readonly string[], listener: () => void): () => void {
    const stops = [...names, EVENTS_MISSED].map(name => onHostEvent(name, () => listener()));
    return () => stops.forEach(stop => stop());
}

/** Listens to an event of the host and returns how to stop listening. */
export function onHostEvent<T>(name: string, listener: (data: T) => void): () => void {
    const stop = window.runtime?.EventsOn?.(name, listener) as unknown;
    return typeof stop === 'function' ? () => { stop(); } : () => {};
}
