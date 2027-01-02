import { afterEach, describe, expect, it, vi } from 'vitest';
import { addToLibrary } from './addToLibrary';
import { describeUploadFailure } from './uploadFailure';

describe('adding a file on the host', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('hands over one path, and tells the reason of the host if it fails', async () => {
        const InstallFiles = vi.fn().mockRejectedValue('the disk is full');
        vi.stubGlobal('go', { main: { App: { InstallFiles } } });

        const error = await addToLibrary('C:/Downloads/A.B.1.var', 'C:/VaM').catch(reason => reason);

        expect(InstallFiles).toHaveBeenCalledWith(['C:/Downloads/A.B.1.var'], 'C:/VaM');
        expect(describeUploadFailure('A.B.1.var', error)).toBe('A.B.1.var could not be added: the disk is full');
    });
});
