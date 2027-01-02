import { VarPackage } from '../types';
import { STATUS_FILTERS } from '../constants';
import { matchStatus, matchType } from './search/matchers';
import { STATUS_TERMS } from './search/vocabulary';

export type PackageGroupType = 'creator' | 'type' | 'status';

/**
 * Whether a bulk action on a creator, category or status reaches this package. Uses the search
 * matcher, so an action reaches exactly the packages that filtering by the same value shows.
 */
export const isPackageInGroup = (pkg: VarPackage, groupType: PackageGroupType, key: string): boolean => {
    switch (groupType) {
        case 'creator': return (pkg.meta.creator || 'Unknown') === key;
        case 'type': return matchType(key.toLowerCase(), pkg);
        case 'status':
            if (key === STATUS_FILTERS.ALL) return true;
            // The matcher lets unknown words through; a bulk action must not.
            return STATUS_TERMS.some(term => term.value === key) && matchStatus(key, pkg);
    }
};
