import { fetchWithAuth } from '../../services/api';
import { hostApp } from '../../services/host';
import { readServerMessage, UploadRejectedError } from './uploadFailure';

/** Adds one file, so that each gets its own result: a path on the host, or the content from a browser. */
export const addToLibrary = async (file: string | File, library: string): Promise<void> => {
    if (typeof file === 'string') {
        await hostApp().InstallFiles([file], library);
        return;
    }
    const form = new FormData();
    form.append('path', library);
    form.append('file', file);
    const response = await fetchWithAuth('/api/upload', { method: 'POST', body: form });
    if (!response.ok) throw new UploadRejectedError(response.status, await readServerMessage(response));
    const answer = await response.json();
    if (!answer.success) throw new UploadRejectedError(response.status, answer.message || '');
};
