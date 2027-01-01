import { CleanupItem } from '../types';
import { fetchWithAuth } from './api';

export type DeleteOutcome =
    | { outcome: 'deleted' }
    | { outcome: 'alreadyMissing' }
    | { outcome: 'unsafeVolume'; message: string }
    | { outcome: 'error'; message: string };

const UNSAFE_VOLUME_MESSAGE = 'recycle bin unavailable on this volume';
const ALREADY_MISSING_MESSAGE = 'file not found';

// Wails rejects with a plain string; the web client throws an Error built from the server's message.
export function describeBackendError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function requestDelete(desktopCall: () => Promise<void>, route: string, body: unknown): Promise<DeleteOutcome> {
    // @ts-ignore
    if (window.go) {
        try {
            await desktopCall();
            return { outcome: 'deleted' };
        } catch (error) {
            const message = describeBackendError(error);
            if (message.includes(ALREADY_MISSING_MESSAGE)) return { outcome: 'alreadyMissing' };
            if (message.includes(UNSAFE_VOLUME_MESSAGE)) return { outcome: 'unsafeVolume', message };
            return { outcome: 'error', message };
        }
    }

    try {
        const response = await fetchWithAuth(route, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.success) return { outcome: 'deleted' };
        if (result.alreadyMissing) return { outcome: 'alreadyMissing' };
        if (result.unsafeVolume) return { outcome: 'unsafeVolume', message: result.message || UNSAFE_VOLUME_MESSAGE };
        return { outcome: 'error', message: result.message || result.error || `Request failed (HTTP ${response.status})` };
    } catch (error) {
        return { outcome: 'error', message: describeBackendError(error) };
    }
}

/**
 * Sends a single file to the recycle bin, distinguishing a real failure from a file that was
 * already gone (nothing to free) or a volume with no recycle bin (the backend deliberately
 * refused to delete, to avoid an unrecoverable loss).
 */
export const deleteFileToRecycleBin = (filePath: string, libraryPath: string): Promise<DeleteOutcome> =>
    // @ts-ignore
    requestDelete(() => window.go.main.App.DeleteFileToRecycleBin(filePath), '/api/delete', { filePath, libraryPath });

/** Like {@link deleteFileToRecycleBin}, but the backend first verifies on disk that the suggestion still holds. */
export const cleanUpPackage = (item: CleanupItem, libraryPath: string): Promise<DeleteOutcome> =>
    // @ts-ignore
    requestDelete(() => window.go.main.App.CleanUpPackage(libraryPath, item), '/api/cleanup', { libraryPath, item });
