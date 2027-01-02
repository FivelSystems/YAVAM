import type { TakenDown } from './services/takenDown';

export type ScanPhase = 'discovered' | 'scanned' | 'analyzed';

export interface VarPackage {
    filePath: string;
    fileName: string;
    size: number;
    meta: {
        creator: string;
        packageName: string;
        version: string;
        description?: string;
        dependencies?: Record<string, any>;
    };
    thumbnailPath: string;
    thumbnailBase64?: string;
    isEnabled: boolean;
    hasThumbnail: boolean;
    missingDeps: string[];
    isDuplicate: boolean;
    isExactDuplicate: boolean;
    type?: string;
    /** License declared in the package's meta.json (e.g. "CC BY", "PC EA"); empty when absent. */
    licenseType?: string;
    categories: string[];
    tags?: string[];
    isCorrupt?: boolean;
    /** No enabled package depends on this one, so removing it breaks nothing. */
    /** No package in any library depends on it. */
    isRemovable?: boolean;
    /** Set for packages that the user's own files use. */
    isUsedByOwnFiles?: boolean;
    /** Set if no online source has this version or a newer one any more. */
    takenDown?: TakenDown;
    /** User rating 0–5 (0 = unrated), version-agnostic, keyed by family in the DB. */
    rating?: number;
    /** User favourite flag, version-agnostic, keyed by family in the DB. */
    isFavorite?: boolean;
    referencedBy?: string[];
    obsoletedBy?: string;
    /** ISO 8601 package creation date; used for date sorting. */
    creationDate?: string;
    /** The library it is in. Only set while several libraries are shown together. */
    libraryName?: string;
    /** Tracks how much we know about this package from the three-phase scan. */
    scanPhase: ScanPhase;
}

/** A folder of packages and what its owner decided about it. */
/** What the folder of a library is to the game, if the game loads nothing from it. */
export type LibraryPause = 'game' | 'content' | 'above';

export interface Library {
    path: string;
    /** Empty shows the folder's name. */
    label: string;
    includeSubfolders: boolean;
    isVisible: boolean;
    isLocked: boolean;
    hasPassword: boolean;
    canEdit: boolean;
    canDownload: boolean;
    canDownloadMany: boolean;
    hasBundleLimit: boolean;
    bundleLimit: number;
    bundleCountsDependencies: boolean;
    /** Unix seconds; 0 means that the library was never read completely. */
    lastScannedAt: number;
    /** On other devices: false until a locked library is unlocked there. */
    isOpen?: boolean;
    /** Set while nothing can be added. */
    pause?: LibraryPause | '';
    /** There is an AddonPackages folder to switch to. */
    canSwitch?: boolean;
}

/** Why Cleanup suggested removing a file. */
export type CleanupKind = 'duplicate' | 'obsolete' | 'corrupt' | 'online';
/** What a deletion is verified against. Needed packages are checked like `online`, but may go although others depend on them. */
export type CleanupReason = CleanupKind | 'online-needed';

/** Where a dependency/dependent lives, for cross-library jump from the panel. */
export interface DependencyLocation {
    query: string;
    found: boolean;
    libraryPath: string;
    libraryLabel: string;
    filePath: string;
    packageName: string;
    creator: string;
    version: string;
    isEnabled: boolean;
}

/** Payload of the "package:analyzed" event — dep/dup/removable flags per package. */
export interface PackageAnalysis {
    filePath: string;
    missingDeps: string[];
    isDuplicate: boolean;
    isExactDuplicate: boolean;
    isRemovable: boolean;
    obsoletedBy?: string;
    referencedBy?: string[];
}

/** Envelope around every scan event; `libraryPath` names the library the event belongs to. */
export interface ScanEvent<T> {
    libraryPath: string;
    payload: T;
}

/** Payload of the "scan:stage" event — progress across all three phases. */
export interface ScanStageProgress {
    stage: 'discovery' | 'scanning' | 'analyzing';
    current: number;
    total: number;
    done: boolean;
}

/** Who started a scan: the user, opening a library, or an action that changed files. */
export type ScanReason = 'requested' | 'opened' | 'followup';

/** One scan of the open library and, once it is done, what it found. */
export interface ScanReport {
    id: number;
    library: string;
    reason: ScanReason;
    state: 'running' | 'done' | 'stopped' | 'failed';
    /** Nothing was known about the library before, so nothing counts as new. */
    isFirst: boolean;
    total: number;
    added: number;
    removed: number;
    /** Corrupt packages that were not known to be corrupt. */
    corrupt: number;
    error?: string;
}

export interface ScanStages {
    discovery: { current: number; total: number; done: boolean };
    scanning:  { current: number; total: number; done: boolean };
    analyzing: { current: number; total: number; done: boolean };
}
