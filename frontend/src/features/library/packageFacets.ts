import { useMemo } from 'react';
import { usePackageContext } from '../../context/PackageContext';
import { VarPackage } from '../../types';
import { buildMatcher, FieldName, fieldsOf, isNonRedistributableLicense, parseSearchQuery } from '../../utils/search';
import { FieldDefinition } from '../../utils/search/fields';
import type { Facet } from './search/FilterPanelParts';
import { unansweredIn } from './searchGap';

type CountedFacet = Facet & { count: number };

const STATUS_TONES: Record<string, Facet['tone']> = { missing: 'error', corrupt: 'error', obsolete: 'warning', duplicate: 'warning' };

export const countMatches = (packages: VarPackage[], term: string): number =>
    packages.filter(buildMatcher(parseSearchQuery(term))).length;

/** The values found in the packages, most common first. */
const countFound = (packages: VarPackage[], field: FieldName, { valuesOf, toTerm = value => value }: FieldDefinition): Facet[] => {
    const facets = new Map<string, CountedFacet>();
    packages.forEach(pkg => new Set(valuesOf?.(pkg)).forEach(label => {
        if (!label) return;
        const value = toTerm(label);
        const facet = facets.get(value) ?? { field, value, label, count: 0 };
        facet.count++;
        facets.set(value, facet);
    }));
    return [...facets.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};

/** What to press for every field of the library, with how many packages have it. */
export const usePackageFacets = (): Partial<Record<FieldName, Facet[]>> => {
    const { packages, creatorStatus, typeStatus, usageGap, takenDownGap } = usePackageContext();
    return useMemo(() => {
        const readable = packages.filter(pkg => !pkg.isCorrupt);
        const toneOf: Partial<Record<FieldName, (value: string) => Facet['tone']>> = {
            status: value => STATUS_TONES[value],
            type: value => typeStatus[value],
            creator: value => creatorStatus[value],
            license: value => (isNonRedistributableLicense(value) ? 'warning' : undefined),
        };
        return Object.fromEntries(fieldsOf('library').map(({ name, definition }) => {
            const counted = definition.terms
                ? definition.terms.map(({ value, label }) => {
                    const term = `${name}:${value}`, isUnknown = unansweredIn(term, { usageGap, takenDownGap }) !== null;
                    return { field: name, value, label, isUnknown, count: isUnknown ? undefined : countMatches(packages, term) };
                })
                : countFound(definition.needsContent ? readable : packages, name, definition);
            return [name, counted.map(facet => ({ ...facet, tone: toneOf[name]?.(facet.value) }))];
        }));
    }, [packages, creatorStatus, typeStatus, usageGap, takenDownGap]);
};
