import { useMemo } from 'react';
import { usePackageContext } from '../../context/PackageContext';
import { VarPackage } from '../../types';
import { buildMatcher, isNonRedistributableLicense, licenseSlug, parseSearchQuery, TokenField } from '../../utils/search';
import { SIZE_TERMS, STATUS_TERMS } from '../../utils/search/vocabulary';

/** One value that can be filtered by, and how many packages have it. */
export interface Facet {
    field: TokenField;
    value: string;
    label: string;
    count: number;
    /** Colours the count when these packages have a problem or cannot be downloaded again for free. */
    tone?: FacetTone;
}

type FacetTone = 'normal' | 'warning' | 'error';

const STATUS_TONES: Record<string, FacetTone> = { missing: 'error', corrupt: 'error', obsolete: 'warning', duplicate: 'warning' };

const withTone = (facets: Facet[], toneOf: (value: string) => FacetTone | undefined): Facet[] =>
    facets.map(facet => ({ ...facet, tone: toneOf(facet.value) }));

export const countMatches = (packages: VarPackage[], term: string): number =>
    packages.filter(buildMatcher(parseSearchQuery(term))).length;

const fixedFacets = (packages: VarPackage[], field: TokenField, terms: readonly { value: string; label: string }[]): Facet[] =>
    terms.map(({ value, label }) => ({ field, value, label, count: countMatches(packages, `${field}:${value}`) }));

/** Facets for the values found in the library, most common first. */
const foundFacets = (packages: VarPackage[], field: TokenField, labelsOf: (pkg: VarPackage) => (string | undefined)[], valueOf = (label: string) => label): Facet[] => {
    const facets = new Map<string, Facet>();
    packages.forEach(pkg => new Set(labelsOf(pkg)).forEach(label => {
        if (!label) return;
        const value = valueOf(label);
        const facet = facets.get(value) ?? { field, value, label, count: 0 };
        facet.count++;
        facets.set(value, facet);
    }));
    return [...facets.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};

export const usePackageFacets = () => {
    const { packages, creatorStatus, typeStatus } = usePackageContext();
    return useMemo(() => {
        // Corrupt packages have no readable content, so only their own status counts them.
        const readable = packages.filter(p => !p.isCorrupt);
        return {
            status: withTone(fixedFacets(packages, 'status', STATUS_TERMS), value => STATUS_TONES[value]),
            category: withTone(foundFacets(readable, 'type', p => (p.categories?.length ? p.categories : [p.type])), value => typeStatus[value]),
            creator: withTone(foundFacets(packages, 'creator', p => [p.meta.creator]), value => creatorStatus[value]),
            favorite: fixedFacets(packages, 'favorite', [{ value: 'true', label: 'Favourites' }]),
            size: fixedFacets(packages, 'size', SIZE_TERMS),
            tag: foundFacets(readable, 'tag', p => p.tags ?? []),
            license: withTone(foundFacets(packages, 'license', p => [p.licenseType?.trim() || 'Unspecified'], licenseSlug), slug => (isNonRedistributableLicense(slug) ? 'warning' : undefined)),
        };
    }, [packages, creatorStatus, typeStatus]);
};
