import { getStoredToken, logout } from './auth';
import { isAnsweredByYavam, reportConnection } from './connection';

/** Keeps track of whether YAVAM can be reached. A request stopped on purpose says nothing about that. */
export async function fetchFromHost(url: string, options?: RequestInit): Promise<Response> {
    try {
        const response = await fetch(url, options);
        reportConnection(isAnsweredByYavam(response));
        return response;
    } catch (error) {
        if (!options?.signal?.aborted) reportConnection(false);
        throw error;
    }
}

export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
    const token = getStoredToken();
    const headers = new Headers(options.headers || {});

    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    const config: RequestInit = {
        ...options,
        headers
    };

    const response = await fetchFromHost(url, config);

    // A 401 for a token that was already cleared is a late answer to a dead session; reacting again would pile up logout events.
    // A guest has no session that could end.
    if (response.status === 401 && token && getStoredToken() === token) {
        console.warn(`[API] 401 Unauthorized from: ${url}`);
        // Token expired or invalid
        logout();
        // window.location.reload(); // FIXED: Do not force reload, let AuthContext handle the modal
    }

    return response;
}
