import { getStoredToken } from './auth';
import { hostApp, isHost } from './host';

const loadFromServer = (filePath: string) => new Promise<string | null>(resolve => {
    const url = `/api/thumbnail?filePath=${encodeURIComponent(filePath)}&token=${getStoredToken() || ''}`;
    const image = new Image();
    image.onload = () => resolve(url);
    image.onerror = () => resolve(null);
    image.src = url;
});

/**
 * Resolves to an address an image can show right away, or to null if the package has no picture.
 * `hasThumbnail` is only a guess until the file was read, so a picture has to prove that it exists.
 */
export const loadThumbnail = async (filePath: string): Promise<string | null> => {
    if (!isHost()) return loadFromServer(filePath);
    try {
        const base64: string = await hostApp().GetPackageThumbnail(filePath);
        return base64 ? `data:image/jpeg;base64,${base64}` : null;
    } catch {
        return null;
    }
};
