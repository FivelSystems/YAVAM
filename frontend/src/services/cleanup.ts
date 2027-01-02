import { CleanupKind } from '../types';
import type { PackageUser } from './actions';
import { hostApp, isHost, request } from './host';

/** Which copy of a duplicate is suggested for keeping. */
export type KeepRule = 'folder' | 'newest' | 'oldest';

export interface KeepPreference {
    rule: KeepRule;
    /** The folder to prefer under the `folder` rule, or null for any folder. Empty is the top of the library. */
    folder: string | null;
}

/** A file that could go, as the backend judged it. */
export interface FoundFile {
    filePath: string;
    kind: CleanupKind;
    /** Equal for the copies of one duplicate. */
    set: string;
    /** Inside the library, with slashes; empty for its top. */
    folder: string;
    isSuggested: boolean;
    reason: '' | 'newer' | 'newer-disabled' | 'used' | 'own-files' | 'own-files-unread';
    newerVersion: string;
    user: PackageUser | null;
}

export interface CleanupAnswer {
    /** Nothing is suggested for a library that was never read to the end. */
    isScanned: boolean;
    findings: FoundFile[];
    /** Own files of the user may need something without YAVAM knowing it. */
    areOwnFilesUnread?: boolean;
}

export interface FreeFile {
    filePath: string;
    /** How many packages of any library depend on it. */
    userCount: number;
    /** A scene, look or preset of the user would miss it. */
    isUsedByOwnFiles?: boolean;
}

/** What a library need not store, because the VaM Hub hands it out for free. */
export interface FreeAgain {
    /** Healthy packages, largest first. */
    files: FreeFile[];
    /** How many more the VaM Hub lists, but not as the very same free file. */
    otherCount: number;
    /** Files the Hub had once and has no more. */
    takenDown?: string[];
    /** Corrupt files that the VaM Hub has in one piece. */
    replaceable: { filePath: string; id: string }[];
}

/** Works out what could go. Nothing is deleted. */
export const findCleanup = (library: string, { rule, folder }: KeepPreference): Promise<CleanupAnswer> => {
    const query = { library, keep: rule, folder };
    return isHost() ? hostApp().FindCleanup(query) : request('/api/cleanup/find', query);
};

/** Only names that the VaM Hub lists anyway are sent to it. */
export const findFreeAgain = (library: string): Promise<FreeAgain> =>
    (isHost() ? hostApp().FindFreeAgain(library) : request('/api/online/free-again', { library }));
