import { hostApp } from './host';
import { OwnFileKind, OwnFilesState } from './ownFiles';

/** A file or folder of the user that could not be read. */
export interface UnreadFile {
    name: string;
    kind: OwnFileKind | 'folder';
    folder: string;
    reason: 'denied' | 'in-use' | 'broken-link' | 'unreadable';
}

/** A game, or another folder with Custom and Saves, and how far it was read. Only the computer that runs YAVAM knows about them. */
export interface OwnFileFolder {
    path: string;
    /** Added by hand: no library belongs to it. */
    isLoose: boolean;
    /** `off` if the user does not want it to be read. */
    state: OwnFilesState;
    /** False for an unplugged drive. What was read last stays valid. */
    isReachable: boolean;
    /** How many files use packages. */
    files: number;
    unread: UnreadFile[];
    unreadCount: number;
    libraries: string[];
}

export const fetchOwnFileFolders = async (): Promise<OwnFileFolder[]> => (await hostApp().GetOwnFileFolders()) ?? [];

/** Reading never changes anything in these folders. */
export const readOwnFiles = async (folder: string, isRead: boolean): Promise<void> => hostApp().ReadOwnFiles(folder, isRead);

/** Resolves once everything was tried again. */
export const retryOwnFiles = async (): Promise<OwnFileFolder[]> => (await hostApp().RetryOwnFiles()) ?? [];

/** The picture beside an own file as a data URL, or "". */
export const fetchOwnFilePicture = async (path: string): Promise<string> => (await hostApp().GetOwnFilePicture(path)) ?? '';
