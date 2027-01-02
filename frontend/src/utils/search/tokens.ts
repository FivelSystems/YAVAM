import { parseSearchQuery, buildQueryString } from './parse';
import { SearchToken, TokenField, ParsedQuery } from './types';

/**
 * Query-string editing helpers shared by the search bar and the filter panel,
 * so both compose the *same* tokenised query instead of parallel filter state.
 * Each function takes and returns a raw query string; combining semantics stay
 * in the matcher (same field ORs, different fields AND).
 */

export const quoteIfNeeded = (value: string): string => (/\s/.test(value) ? `"${value}"` : value);

const formatChunk = (field: TokenField, value: string): string =>
    `${field}:${quoteIfNeeded(value)}`;

const asksForStatus = (status: string) => ({ tokens }: ParsedQuery): boolean => tokens.some(({ field, value }) => field === 'status' && value === status);

/** Whether the answer depends on knowing everything that could use a package. */
export const asksForUnused = asksForStatus('unused');
/** Whether only the online sources can answer it. */
export const asksForTakenDown = asksForStatus('taken-down');

/** True when a `require` token for this field/value is present (case-insensitive). */
export const hasToken = (query: string, field: TokenField, value: string): boolean =>
    parseSearchQuery(query).tokens.some(
        t => t.op === 'require' && t.field === field && t.value === value.toLowerCase(),
    );

/** True when any `require` token addresses this field. */
export const hasField = (query: string, field: TokenField): boolean =>
    parseSearchQuery(query).tokens.some(t => t.op === 'require' && t.field === field);

/** Add a `require` token, lifting an exclusion of the same value: both together would match nothing. */
export const addToken = (query: string, field: TokenField, value: string): string => {
    if (hasToken(query, field, value)) return query;
    const kept = parseSearchQuery(query).tokens.filter(
        t => !(t.op === 'exclude' && t.field === field && t.value === value.toLowerCase()),
    );
    return buildQueryString([...kept, ...parseSearchQuery(formatChunk(field, value)).tokens]);
};

export const removeToken = (query: string, field: TokenField, value: string): string => {
    const tokens = parseSearchQuery(query).tokens.filter(
        t => !(t.op === 'require' && t.field === field && t.value === value.toLowerCase()),
    );
    return buildQueryString(tokens);
};

/** Add the token if absent, remove it if present — the click behaviour of a facet. */
export const toggleToken = (query: string, field: TokenField, value: string): string =>
    hasToken(query, field, value)
        ? removeToken(query, field, value)
        : addToken(query, field, value);

/** Switch a token between "only these" and "not these". */
export const invertToken = (token: SearchToken): SearchToken =>
    token.op === 'exclude'
        ? { ...token, op: 'require', raw: token.raw.slice(1) }
        : { ...token, op: 'exclude', raw: `-${token.raw.replace(/^\+/, '')}` };

/** Drop every `require` token of a field (e.g. "All Packages" clearing `status:`). */
export const clearField = (query: string, field: TokenField): string =>
    buildQueryString(
        parseSearchQuery(query).tokens.filter(t => !(t.op === 'require' && t.field === field)),
    );

/** Read the active exact-rating filter (`rating:N`), or 0 when none is set. */
export const getRating = (query: string): number => {
    const token = parseSearchQuery(query).tokens.find(
        t => t.op === 'require' && t.field === 'rating' && /^\d+$/.test(t.value),
    );
    if (!token) return 0;
    const n = parseInt(token.value, 10);
    return Number.isFinite(n) ? n : 0;
};

/**
 * Set the rating filter to exactly N stars, replacing any existing rating token.
 * Rating is an exact match, not a minimum: with no way to also set an upper
 * bound, a minimum couldn't express "show me only the 3-star ones", and a
 * package has a single rating so ORing values is meaningless. `n <= 0` clears it.
 */
export const setRating = (query: string, n: number): string => {
    const cleared = clearField(query, 'rating');
    return n > 0 ? addToken(cleared, 'rating', String(n)) : cleared;
};
