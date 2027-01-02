import { Library } from '../../types';

/** One sentence about what other devices can do with a library, from all its switches. */
export const describeSharing = ({ isVisible, isLocked, hasPassword, canDownload, canDownloadMany, canEdit }: Library): string => {
    if (!isVisible) return 'Other devices cannot see this library.';
    const allowed = [
        'look around',
        canDownload && (canDownloadMany ? 'download' : 'download one package at a time'),
        canEdit && 'make changes',
    ].filter((ability): ability is string => Boolean(ability));
    const abilities = allowed.length > 1 ? `${allowed.slice(0, -1).join(', ')} and ${allowed[allowed.length - 1]}` : `only ${allowed[0]}`;
    const who = !isLocked ? 'Other' : hasPassword ? 'With this library’s password, other' : 'After signing in again, other';
    return `${who} devices can ${abilities}.`;
};
