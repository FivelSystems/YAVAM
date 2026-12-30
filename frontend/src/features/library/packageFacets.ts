import { useMemo } from 'react';
import { usePackageContext } from '../../context/PackageContext';
import { STATUS_FILTERS } from '../../constants';
import { VarPackage } from '../../types';
import { isNonRedistributableLicense, licenseSlug, UNSPECIFIED_LICENSE } from '../../utils/search';
import { isStandalone } from './SidebarGroupMenu';

export interface FacetOption {
    value: string;
    label: string;
    count: number;
    /** Tints the count of a value that needs attention. */
    tone?: 'normal' | 'warning' | 'error';
    /** Tooltip for values whose label alone isn't self-explanatory. */
    title?: string;
}

const STATUS_FACETS: (Omit<FacetOption, 'count'> & { matches: (pkg: VarPackage) => boolean })[] = [
    { value: STATUS_FILTERS.ENABLED, label: 'Enabled', matches: p => p.isEnabled },
    { value: STATUS_FILTERS.DISABLED, label: 'Disabled', matches: p => !p.isEnabled },
    { value: STATUS_FILTERS.MISSING_DEPS, label: 'Missing Deps', tone: 'error', matches: p => !!p.missingDeps?.length },
    { value: STATUS_FILTERS.VERSION_CONFLICTS, label: 'Conflicts', tone: 'warning', matches: p => !!p.isDuplicate },
    { value: STATUS_FILTERS.EXACT_DUPLICATES, label: 'Duplicates', tone: 'warning', matches: p => !!p.isExactDuplicate },
    { value: STATUS_FILTERS.STANDALONE, label: 'Standalone', title: 'Self-contained: declares no dependencies of its own.', matches: isStandalone },
    { value: STATUS_FILTERS.REMOVABLE, label: 'Removable', title: "No other package depends on these, so removing them won't break anything.", matches: p => !!p.isRemovable },
];

export const ATTENTION_STATUSES: string[] = [
    STATUS_FILTERS.MISSING_DEPS, STATUS_FILTERS.VERSION_CONFLICTS, STATUS_FILTERS.EXACT_DUPLICATES, STATUS_FILTERS.CORRUPT,
];

/** True for exactly the packages that filtering by {@link ATTENTION_STATUSES} shows. */
export const needsAttention = (pkg: VarPackage): boolean =>
    !!(pkg.isCorrupt || pkg.missingDeps?.length || pkg.isDuplicate || pkg.isExactDuplicate);

export const statusLabel = (value: string): string | undefined =>
    value === STATUS_FILTERS.CORRUPT ? 'Corrupt' : STATUS_FACETS.find(facet => facet.value === value)?.label;

const countBy = (packages: VarPackage[], keyOf: (pkg: VarPackage) => string): [string, number][] => {
    const counts = new Map<string, number>();
    packages.forEach(pkg => counts.set(keyOf(pkg), (counts.get(keyOf(pkg)) ?? 0) + 1));
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

const licenseLabel = (packages: VarPackage[], slug: string): string =>
    slug === UNSPECIFIED_LICENSE ? 'Unspecified' : (packages.find(p => licenseSlug(p.licenseType) === slug)?.licenseType ?? slug).trim();

/** Every value the library can be filtered by, with how many packages have it, most common first. */
export const usePackageFacets = () => {
    const { packages, creatorStatus, typeStatus } = usePackageContext();

    // Corrupt packages have no readable content, so only their own status counts them.
    const readable = useMemo(() => packages.filter(p => !p.isCorrupt), [packages]);

    const statuses = useMemo<FacetOption[]>(() => [
        ...STATUS_FACETS.map(({ matches, ...facet }) => ({ ...facet, count: readable.filter(matches).length })),
        { value: STATUS_FILTERS.CORRUPT, label: 'Corrupt', tone: 'error', count: packages.length - readable.length },
    ], [packages, readable]);

    const categories = useMemo<FacetOption[]>(
        () => countBy(readable, p => p.type || 'Other').map(([value, count]) => ({ value, label: value, count, tone: typeStatus[value] })),
        [readable, typeStatus],
    );

    const creators = useMemo<FacetOption[]>(
        () => countBy(packages, p => p.meta.creator || 'Unknown').map(([value, count]) => ({ value, label: value, count, tone: creatorStatus[value] })),
        [packages, creatorStatus],
    );

    const licenses = useMemo<FacetOption[]>(
        () => countBy(packages, p => licenseSlug(p.licenseType)).map(([value, count]) => ({
            value, count, label: licenseLabel(packages, value), tone: isNonRedistributableLicense(value) ? 'warning' : undefined,
        })),
        [packages],
    );

    return { statuses, categories, creators, licenses };
};
