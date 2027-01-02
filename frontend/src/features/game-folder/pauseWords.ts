import { Outsider } from '../../services/librarySwitch';
import { LibraryPause } from '../../types';

const WRONG: Record<LibraryPause, string> = {
    game: 'is the game folder',
    content: 'is a folder for your own files',
    above: 'is a folder around the game',
};

/** Said after the name of the library. */
export const whatIsWrong = (pause: LibraryPause) => WRONG[pause];

export const STAY_REASONS: Record<Outsider['stays'], string> = {
    '': '',
    taken: 'same name already in AddonPackages',
    'own-files': 'YAVAM only reads this folder',
    'other-library': 'belongs to another library',
    'not-from-game': '',
};

/** "Creator.Some.Name.3.var.disabled" in parts. */
export const partsOf = (fileName: string) => {
    const [creator, ...rest] = fileName.replace(/\.var(\.disabled)?$/i, '').split('.');
    const version = rest.length > 1 ? rest.pop() : '';
    return { creator, name: rest.join('.') || creator, version };
};
