import { VarPackage } from '../types';
import { hostApp, isHost, request } from './host';

/** Why nobody can say that a package is unused. `unknown`: there is no answer, or this device may not ask. */
export type UsageGap = '' | 'libraries' | 'reading' | 'partial' | 'unknown';

/** What decides whether packages are unused, besides the packages that depend on them. */
export interface Usage {
    gap: UsageGap;
    /** Libraries that were never read completely, as far as this device can open them. */
    unreadIn: string[];
    /** False if no own files are read at all. */
    isOwnChecked: boolean;
    /** Packages that the user's own files use, see {@link familyOf}. */
    ownFamilies: string[];
}

export const fetchUsage = async (): Promise<Usage> => (isHost() ? hostApp().GetUsage() : request('/api/packages/usage', {}));

/** A package in every version, as the host names it. */
export const familyOf = ({ meta }: VarPackage) => `${meta?.creator}.${meta?.packageName}`.toLowerCase();
