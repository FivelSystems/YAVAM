import { normalizePath } from '../../utils/normalizePath';

const STORAGE_KEY = 'pocket';
const OFFER_PREFIX = 'hub:';
const DISABLED_ENDING = /\.disabled$/i;

/** What an action or the pocket is about: files by their path, and packages that can be downloaded by their name. */
export type Content = readonly string[];

/** `id` is the name of the file without its ending, such as `Creator.Name.3`. */
export const offerKey = (id: string) => OFFER_PREFIX + id;

/** Equal for a file before and after it is enabled or disabled. */
export const contentId = (key: string) => (key.startsWith(OFFER_PREFIX) ? key.toLowerCase() : normalizePath(key).replace(DISABLED_ENDING, ''));

export const splitContent = (content: Content) => ({
    paths: content.filter(key => !key.startsWith(OFFER_PREFIX)),
    offers: content.filter(key => key.startsWith(OFFER_PREFIX)).map(key => key.slice(OFFER_PREFIX.length)),
});

export const addContent = (content: Content, added: Content): Content => {
    const known = new Set(content.map(contentId));
    return [...content, ...added.filter(key => !known.has(contentId(key)) && known.add(contentId(key)))];
};

export const removeContent = (content: Content, removed: Content): Content => {
    const gone = new Set(removed.map(contentId));
    return content.filter(key => !gone.has(contentId(key)));
};

/** Two copies of the same file are one package. */
export const countContent = (content: Content) => new Set(content.map(key => contentId(key).split('/').pop())).size;

export const readPocket = (): Content => {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        return Array.isArray(saved) ? saved.filter(key => typeof key === 'string') : [];
    } catch {
        return [];
    }
};

/** False if the browser has no room for it, so it only lasts until the page closes. */
export const savePocket = (content: Content): boolean => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(content));
        return true;
    } catch {
        return false;
    }
};
