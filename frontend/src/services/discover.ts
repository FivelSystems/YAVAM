import type { PackageUser } from './actions';
import { hostApp, HostError, isHost, request } from './host';

export const ONLINE_CHANGED_EVENT = 'online:changed';

export type Price = 'free' | 'paid' | 'early-access';
export type OnlineSort = 'newest' | 'hot' | 'trending' | 'downloads' | 'rating' | 'name';
/** `missing` are packages the open library needs and no library has, `updates` newer versions of what it has. */
export type OnlineList = 'missing' | 'updates';

/** Left out of the answers of the VaM Hub, which cannot search that way. */
export interface OnlineExclusions {
    words: string[];
    creators: string[];
    tags: string[];
    types: string[];
    prices: Price[];
    lists: OnlineList[];
}

export interface OnlineQuery {
    /** The open library, which everything is compared with. */
    library: string;
    /** Packages of any of these. Empty means the whole VaM Hub. */
    lists: OnlineList[];
    text: string;
    creator: string;
    tag: string;
    /** Categories, any of which may match. */
    types: string[];
    price: Price | '';
    excluded: OnlineExclusions;
    sort: OnlineSort;
    page: number;
    perPage: number;
}

/** One package file on the VaM Hub, or a page there that has none. */
export interface OnlineListing {
    /** `Creator.Name.3`, or something else for a page without a file. */
    id: string;
    /** Empty for a page without a file. */
    fileName: string;
    title: string;
    tagLine: string;
    creator: string;
    version: string;
    type: string;
    licenseType: string;
    size: number;
    imageUrl: string;
    resourceId: number;
    pageUrl: string;
    price: Price;
    /** False for what only its creator hands out, on another site. */
    canDownload: boolean;
    downloads: number;
    /** Unix seconds; 0 if unknown. */
    updatedAt: number;
    /** Libraries with the newest version there is here, the open one first. With `hasUpdate` that is an older one than this. */
    installedIn: string[];
    installedPath: string;
    /** The newest version in the open library, or in any other. */
    installedVersion: string;
    hasUpdate: boolean;
    /** How many packages of the open library miss it. */
    neededBy: number;
}

export interface OnlinePage {
    listings: OnlineListing[];
    total: number;
    perPage: number;
}

/** Something a package depends on, and where it can be had. */
export interface Needed {
    declared: string;
    creator: string;
    packageName: string;
    /** Set when a library has it. */
    filePath: string;
    library: string;
    /** Set when the VaM Hub has it. */
    id: string;
    size: number;
    imageUrl: string;
    canDownload: boolean;
    /** Only a different version than asked for exists. */
    isOtherVersion: boolean;
}

export interface OnlineDetail extends OnlineListing {
    dependencies: Needed[];
    missingFor: PackageUser[];
}

export interface OnlineCounts {
    missing: number;
    updates: number;
}

export const fetchIsOnline = async (): Promise<boolean> =>
    (isHost() ? hostApp().IsOnline() : (await request<{ isOnline: boolean }>('/api/online/status')).isOnline);

/** Only the computer that runs YAVAM can do this. */
export const setOnline = (isOnline: boolean): Promise<void> => hostApp().SetOnline(isOnline);

export const browseOnline = (query: OnlineQuery): Promise<OnlinePage> =>
    (isHost() ? hostApp().BrowseOnline(query) : request('/api/online/browse', query));

export const countOnline = (library: string): Promise<OnlineCounts> =>
    (isHost() ? hostApp().CountOnline(library) : request('/api/online/count', { library }));

export const describeOnline = (library: string, id: string): Promise<OnlineDetail> =>
    (isHost() ? hostApp().DescribeOnline(library, id) : request('/api/online/detail', { library, id }));

/** Where the dependencies can be had that a package's library lacks. The VaM Hub is asked only with `isOnline`. */
export const findMissing = (filePath: string, isOnline: boolean): Promise<Needed[]> =>
    (isHost() ? hostApp().FindMissing(filePath, isOnline) : request('/api/online/missing', { filePath, isOnline }));

/** After a failure YAVAM waits a moment before it asks the VaM Hub again. This skips the wait. */
export const tryHubAgain = async (): Promise<void> => { if (isHost()) await hostApp().TryHubAgain(); };

/** The desktop window only passes on the text of an error. */
export const isHubDown = (error: unknown) =>
    (error instanceof HostError ? error.code === 'hub-down' : String(error).includes('the VaM Hub is not answering'));

export const openWebPage = (url: string) => {
    if (window.runtime?.BrowserOpenURL && isHost()) window.runtime.BrowserOpenURL(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
};
