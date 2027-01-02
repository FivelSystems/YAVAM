import { hostApp, isHost, request } from './host';

/** How far the user's own files were read. `off`: no library belongs to a game. `partial`: something could not be read. */
export type OwnFilesState = '' | 'off' | 'reading' | 'partial' | 'done';
export type OwnFileKind = 'scene' | 'look' | 'pose' | 'clothing' | 'hair' | 'skin' | 'file';

/** A scene, look or preset of the user. */
export interface OwnFile {
    name: string;
    kind: OwnFileKind;
    /** Inside the game's folder, with slashes. */
    folder: string;
    game: string;
    /** Outside any game that has a library, so it can use a copy in every library. */
    isLoose: boolean;
    path: string;
}

/** Own files that need a package. On other devices it stays empty and only says that there are some. */
export interface OwnUse {
    files: OwnFile[];
    count: number;
}

/** The files of a game use a package, but have another copy: their `own`, a `twin` beside this one, or one in any `other` library. */
export interface CoveredGame {
    /** Empty on other devices. */
    game: string;
    by: 'own' | 'twin' | 'other';
}

export interface OwnFilesAnswer {
    state: OwnFilesState;
    use: OwnUse | null;
    covered?: CoveredGame[];
}

export const OWN_FILES_CHANGED = 'own-files:changed';

export const isOwnUseUnknown = (state: OwnFilesState) => state === 'reading' || state === 'partial';

/** The own files that would miss this very copy of a package. */
export const findOwnFilesUsing = (filePath: string): Promise<OwnFilesAnswer> =>
    (isHost() ? hostApp().FindOwnFilesUsing(filePath) : request('/api/own-files/using', { filePath }));
