import { OwnFile, OwnFileKind, OwnFilesState, OwnUse } from '../../services/ownFiles';
import { listed } from '../../utils/listed';
import { NamePrivacy } from '../../utils/shownName';

const KINDS: Record<OwnFileKind, string> = {
    scene: 'Scene', look: 'Look', pose: 'Pose preset', clothing: 'Clothing preset', hair: 'Hair preset', skin: 'Skin preset', file: 'File',
};
const NAMES_SHOWN = 3;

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

/** Names of the games the files belong to. */
export const gamesOf = ({ files }: OwnUse) => [...new Set(files.map(({ game }) => game))];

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
