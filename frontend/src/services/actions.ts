import { CleanupReason } from '../types';
import type { TakenDown } from './takenDown';
import { hostApp, isHost, request } from './host';
import type { OwnFilesState, OwnUse } from './ownFiles';

export type ActionMode = 'enable' | 'disable' | 'delete' | 'install' | 'download';
/** `locked` copies cannot take part, `available` ones exist as well but nobody asked to touch them. */
export type CopyState = 'run' | 'skip' | 'locked' | 'available';
export type CopyReason = '' | 'already-there' | 'already-enabled' | 'already-disabled' | 'corrupt' | 'skipped' | 'used' | 'not-permitted' | 'adding-paused' | 'from-creator' | 'not-offered' | 'own-files' | 'own-files-unread';

export interface PlannedPackage {
    filePath: string;
    library: string;
    fileName: string;
    creator: string;
    packageName: string;
    version: string;
    type: string;
    licenseType: string;
    size: number;
    isEnabled: boolean;
    isCorrupt: boolean;
    /** Only for packages that are not on this computer yet. */
    online?: { id: string; resourceId: number; imageUrl: string; canDownload: boolean };
}

/** A package that depends on another one. */
export type PackageUser = Pick<PlannedPackage, 'filePath' | 'creator' | 'packageName' | 'version'>;

/** One file the action could reach. For installing it is the file to be made. */
export interface PlanCopy {
    key: string;
    library: string;
    /** Inside the library; empty for its top. */
    folder: string;
    filePath: string;
    size: number;
    state: CopyState;
    reason: CopyReason;
    /** Packages that still need it. At most fifty are named; `userCount` has them all. */
    users: PackageUser[];
    userCount: number;
    /** Scenes, looks and presets of the user that would miss it. */
    ownUse?: OwnUse | null;
    hasTwin: boolean;
}

/** One package with all its copies. */
export interface PlanRow {
    key: string;
    package: PlannedPackage;
    /** The row that brought this one as a dependency; empty for picked packages. */
    parent: string;
    copies: PlanCopy[];
    needs: string[];
    /** Dependencies that were found nowhere. */
    missing: number;
}

export interface DownloadLimit {
    library: string;
    used: number;
    limit: number;
}

/** What people should know before files are deleted. The lists hold row keys unless they name users or libraries. */
export interface Removal {
    lastCopies: string[];
    paid: string[];
    again: string[];
    broken: PackageUser[];
    brokenCount: number;
    keptForOthers: number;
    /** Dependencies that stay because not all own files were read. */
    keptUnread?: number;
    /** What own files lose: `here` the copy their game loads, `away` the last one they could use. `spare` libraries still have one. */
    own?: { here: OwnUse | null; away: OwnUse | null; spare: string[] };
    untouched: string[];
    keptTwins: string[];
    takenDown?: LostOnline[];
    /** Nobody can say right now if all of it is still online. */
    isOnlineUnknown?: boolean;
    /** Libraries that were never read completely, so a copy may be in them. */
    unreadIn?: string[];
    /** There are libraries that this device cannot open. */
    isPartial?: boolean;
}

/** A package that no online source has any more. */
export interface LostOnline extends TakenDown {
    key: string;
    /** Libraries that keep this version, or else a newer one. Empty if the last copy goes. */
    staysIn: string[];
    isNewerThere: boolean;
}

export interface ActionPlan {
    mode: ActionMode | 'look';
    rows: PlanRow[];
    /** How many of the picked packages each library holds. */
    presence: Record<string, number>;
    /** Libraries that were never read completely, so what depends on a package there is not known. */
    unscanned: string[];
    limits: DownloadLimit[];
    /** Rows that fit when a download exceeds a limit. */
    fitting: string[];
    removal?: Removal;
    ownFiles?: OwnFilesState;
}

export interface ActionRequest {
    mode: ActionMode | 'look';
    paths: string[];
    /** Names of packages that can be downloaded, such as `Creator.Name.3`. */
    offers: string[];
    targets: string[];
    /** The targets that were ticked, as opposed to those the packages came from. */
    chosen: string[];
    includeDependencies: boolean;
    includeUsed: boolean;
    /** Single copies switched on or off, by their key. */
    overrides: Record<string, boolean>;
    /** Why Cleanup suggested some of the paths. The backend verifies it again right before deleting. */
    cleanup?: Record<string, CleanupReason>;
}

/** Works out what an action would do right now. Nothing changes. */
export const planAction = (wanted: ActionRequest): Promise<ActionPlan> =>
    (isHost() ? hostApp().PlanAction(wanted) : request<ActionPlan>('/api/actions/plan', { request: wanted, confirmed: [] }));

/** Starts the action for the copies that were confirmed and resolves to the id of the job. */
export const startAction = async (wanted: ActionRequest, confirmed: string[]): Promise<string> =>
    (isHost() ? hostApp().StartAction(wanted, confirmed) : (await request<{ jobId: string }>('/api/actions/start', { request: wanted, confirmed })).jobId);

/** Saves the packages outside the libraries. Resolves to the id of the job, or to nothing if there is none to follow. */
export async function startDownload(wanted: ActionRequest, confirmed: string[]): Promise<{ jobId: string } | 'cancelled' | 'handed-over'> {
    if (isHost()) {
        const jobId: string = await hostApp().SaveAsZip(wanted, confirmed);
        return jobId ? { jobId } : 'cancelled';
    }
    const { url } = await request<{ url: string }>('/api/actions/download', { request: wanted, confirmed });
    const link = document.createElement('a');
    link.href = url;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return 'handed-over';
}
