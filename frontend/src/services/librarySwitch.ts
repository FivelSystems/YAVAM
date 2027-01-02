import { LibraryPause } from '../types';
import { hostApp } from './host';

/** Sent when a library reads AddonPackages instead of the folder it was on. */
export const LIBRARY_SWITCHED_EVENT = 'library:switched';

export interface LibrarySwitched {
    from: string;
    to: string;
}

/** A package of the library that lies outside AddonPackages. */
export interface Outsider {
    filePath: string;
    fileName: string;
    /** Inside the library; empty for its top. */
    folder: string;
    size: number;
    /** Empty for packages that can be moved. */
    stays: '' | 'taken' | 'own-files' | 'other-library' | 'not-from-game';
}

export interface SwitchPlan {
    kind: LibraryPause;
    target: string;
    /** AddonPackages is a library already. */
    isTwin: boolean;
    /** There may be packages that YAVAM does not know about. */
    isUnscanned: boolean;
    outsiders: Outsider[];
}

export const planSwitch = (library: string): Promise<SwitchPlan> => hostApp().PlanLibrarySwitch(library);

/** Moves the files first, as a job, and switches once all of them have arrived. */
export const switchLibrary = (library: string, moves: string[]): Promise<string> => hostApp().SwitchLibrary(library, moves);
