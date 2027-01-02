import { VarPackage } from '../../types';
import { licenseSlug, priceOfLicense } from './license';
import { matchRating, matchSize, matchStatus, matchType } from './matchers';
import { ONLINE_STATUS_TERMS, ONLINE_TYPE_TERMS, PRICE_TERMS, RATING_TERMS, SIZE_TERMS, STATUS_TERMS, Term } from './vocabulary';

/** Where something is searched: in the packages on this computer, or on the VaM Hub. */
export type SearchScope = 'library' | 'online';

export interface FieldDefinition {
    /** Title in the filter panel. Neighbours with the same title share one section. */
    title: string;
    hint: string;
    matches: (value: string, pkg: VarPackage) => boolean;
    /** The values there are. Without them, the ones found in the packages are offered. */
    terms?: readonly Term[];
    /** What a package has, as people read it. Needed when there are no fixed terms. */
    valuesOf?: (pkg: VarPackage) => (string | undefined)[];
    /** Turns such a value into the one that is searched for. */
    toTerm?: (value: string) => string;
    /** Corrupt packages are not counted, because their content is unknown. */
    needsContent?: boolean;
    /** There can be hundreds, so only the most common ones are shown to press. */
    hasMany?: boolean;
    /** Values are suggested for an ordinary word too, without typing the field. */
    suggestsForWords?: boolean;
    /** Not offered while no package has a value, such as with a single library on screen. */
    needsValues?: boolean;
    /** More values to suggest while typing. */
    examples?: readonly string[];
    /** Set if other values can be typed than those to press. */
    typeLabel?: string;
    /** Set if the VaM Hub can be searched by it as well. */
    online?: { hint?: string; terms?: readonly Term[] };
}

/**
 * Everything that can be searched by, in the order of the filter panel. The parser, the
 * matcher, the suggestions and the filter panels of the library and of Discover are all
 * built from this list, so a field that is added here appears in each of them.
 */
export const FIELDS = {
    status: {
        title: 'Status', hint: 'enabled, disabled, missing, corrupt…', terms: STATUS_TERMS, matches: matchStatus,
        online: { hint: 'needed, update', terms: ONLINE_STATUS_TERMS },
    },
    type: {
        title: 'Category', hint: 'scene, look, clothing…', needsContent: true, suggestsForWords: true, matches: matchType,
        valuesOf: pkg => (pkg.categories?.length ? pkg.categories : [pkg.type]),
        online: { terms: ONLINE_TYPE_TERMS },
    },
    price: {
        title: 'Price', hint: 'free, paid, early-access', terms: PRICE_TERMS,
        matches: (value, pkg) => priceOfLicense(pkg.licenseType) === value,
        online: {},
    },
    creator: {
        title: 'Creator', hint: 'filter by creator', hasMany: true, suggestsForWords: true,
        valuesOf: pkg => [pkg.meta?.creator],
        matches: (value, pkg) => (pkg.meta?.creator || '').toLowerCase() === value,
        online: {},
    },
    library: {
        title: 'Library', hint: 'of the ones shown together', needsValues: true,
        valuesOf: pkg => [pkg.libraryName],
        // With a single library on screen, every package is in the one that is meant.
        matches: (value, pkg) => !pkg.libraryName || pkg.libraryName.toLowerCase() === value,
    },
    rating: { title: 'Yours', hint: '1–5 stars, or >=4', terms: RATING_TERMS, examples: ['1', '2', '3', '4', '5', '<=2'], matches: matchRating },
    favorite: {
        title: 'Yours', hint: 'true / false', terms: [{ value: 'true', label: 'Favourites' }], examples: ['false'],
        matches: (value, pkg) => !!pkg.isFavorite === (value !== 'false'),
    },
    size: { title: 'Size', hint: '>100mb, 10mb..1gb', terms: SIZE_TERMS, examples: ['10mb..100mb'], typeLabel: 'Type a size…', matches: (value, pkg) => matchSize(value, pkg.size) },
    tag: {
        title: 'Tag', hint: 'filter by tag', needsContent: true, hasMany: true, suggestsForWords: true,
        valuesOf: pkg => pkg.tags ?? [],
        matches: (value, pkg) => (pkg.tags || []).some(tag => tag.toLowerCase() === value),
        online: {},
    },
    license: {
        title: 'License', hint: 'cc-by, pc, fc…',
        valuesOf: pkg => [pkg.licenseType?.trim() || 'Unspecified'], toTerm: licenseSlug,
        matches: (value, pkg) => licenseSlug(pkg.licenseType) === value,
    },
} satisfies Record<string, FieldDefinition>;

export type FieldName = keyof typeof FIELDS;

const isField = (name: string): name is FieldName => Object.prototype.hasOwnProperty.call(FIELDS, name);

export const fieldNamed = (name: string): FieldName | null => (isField(name.toLowerCase()) ? name.toLowerCase() as FieldName : null);

/** What a field means in one place. Null if it cannot be searched by there. */
export const definitionOf = (name: FieldName, scope: SearchScope): FieldDefinition | null => {
    const definition: FieldDefinition = FIELDS[name];
    if (scope === 'library') return definition;
    return definition.online ? { ...definition, ...definition.online } : null;
};

export const fieldsOf = (scope: SearchScope): { name: FieldName; definition: FieldDefinition }[] =>
    (Object.keys(FIELDS) as FieldName[]).flatMap(name => {
        const definition = definitionOf(name, scope);
        return definition ? [{ name, definition }] : [];
    });

/** Every value the packages have, for the fields without fixed ones. */
export const findValues = (packages: VarPackage[]): Partial<Record<FieldName, string[]>> =>
    Object.fromEntries(fieldsOf('library').flatMap(({ name, definition: { valuesOf, toTerm } }) => {
        if (!valuesOf) return [];
        const found = new Map<string, string>();
        for (const pkg of packages) {
            for (const label of valuesOf(pkg)) {
                const value = label && (toTerm?.(label) ?? label);
                if (value && !found.has(value.toLowerCase())) found.set(value.toLowerCase(), value);
            }
        }
        return [[name, [...found.values()].sort((a, b) => a.localeCompare(b))]];
    }));
