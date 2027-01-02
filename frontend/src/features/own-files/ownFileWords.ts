import { UnreadFile } from '../../services/ownFileFolders';
import { CoveredGame, OwnFile, OwnFileKind, OwnFilesState, OwnUse } from '../../services/ownFiles';
import { listed } from '../../utils/listed';
import { NamePrivacy } from '../../utils/shownName';

const KINDS: Record<OwnFileKind, string> = {
    scene: 'Scene', look: 'Look', pose: 'Pose preset', clothing: 'Clothing preset', hair: 'Hair preset', skin: 'Skin preset', file: 'File',
};
const NAMES_SHOWN = 3;

export const kindOf = (kind: UnreadFile['kind']) => (kind === 'folder' ? 'Folder' : KINDS[kind]);

export const UNREAD_REASONS: Record<UnreadFile['reason'], string> = {
    denied: 'Windows does not allow reading it',
    'in-use': 'another program is using it',
    'broken-link': 'it leads to a place that is not there',
    unreadable: 'it could not be read',
};

export const describeOwnFile = ({ kind, folder }: OwnFile, { hidePackageNames }: NamePrivacy) =>
    [KINDS[kind], !hidePackageNames && folder.split('/').join(' / ')].filter(Boolean).join(' · ');

export const shownFileName = ({ name }: OwnFile, { hidePackageNames }: NamePrivacy) => (hidePackageNames ? 'Hidden name' : name);

/** "3 of your own files", or without a number where that must stay unknown. */
export const countOwnFiles = ({ count }: OwnUse) => (count > 0 ? `${count.toLocaleString()} of your own files` : 'Your own files');

/** A few names, then how many more. */
export const nameOwnFiles = ({ files, count }: OwnUse, privacy: NamePrivacy) => {
    if (files.length === 0) return 'They';
    if (privacy.hidePackageNames) return count === 1 ? 'It' : 'They';
    const shown = files.slice(0, NAMES_SHOWN).map(({ name }) => name), more = count - shown.length;
    return more > 0 ? `${shown.join(', ')} and ${more.toLocaleString()} more` : listed(shown);
};

/** Why the files have nothing else to use. */
export const describeNoCopy = ({ files }: OwnUse) => {
    const games = [...new Set(files.filter(({ isLoose }) => !isLoose).map(({ game }) => game))];
    if (games.length > 0) return `${listed(games)} has no copy of its own`;
    return files.length > 0 ? 'no other library has a copy' : 'the game has no copy of its own';
};

const COPY_WORDS: Record<CoveredGame['by'], string> = { own: ', which has its own copy.', twin: ', which has another copy.', other: '. Another library has a copy too.' };

/** Own files that use a package, but would not miss this copy. */
export const describeCovered = ({ game, by }: CoveredGame) => (game ? `Used by your own files in ${game}${COPY_WORDS[by]}` : 'Your own files can use another copy of it.');

/** Why nobody can say yet that no own file uses something. */
export const describeGap = (state: OwnFilesState, what: string) => (state === 'reading'
    ? `Your own files are still being read, so YAVAM can’t say yet whether they use ${what}.`
    : `YAVAM could not read all of your own files, so one of them may still use ${what}.`);

export const mergeOwnUse = (uses: (OwnUse | null | undefined)[]): OwnUse | null => {
    const known = uses.filter(use => use != null);
    if (known.length === 0) return null;
    const files = [...new Map(known.flatMap(use => use.files).map(file => [`${file.game}/${file.folder}/${file.name}`, file])).values()];
    return { files, count: Math.max(files.length, ...known.map(({ count }) => count)) };
};
