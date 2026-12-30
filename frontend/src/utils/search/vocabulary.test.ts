import { describe, expect, it } from 'vitest';
import { getSuggestions } from './suggest';
import { addToken, buildQueryString, hasToken, invertToken, parseSearchQuery } from './index';

describe('status words', () => {
    it.each([
        ['missing-deps', 'missing'], ['version-conflicts', 'obsolete'], ['conflict', 'obsolete'], ['exact-duplicates', 'duplicate'], ['exact-duplicate', 'duplicate'],
    ])('turns the older %s into %s', (older, current) => {
        expect(hasToken(`status:${older}`, 'status', current)).toBe(true);
        expect(buildQueryString(parseSearchQuery(`-Status:${older}`).tokens)).toBe(`-Status:${current}`);
    });

    it('does not add a filter twice under two names', () => {
        expect(addToken('status:missing-deps', 'status', 'missing')).toBe('status:missing-deps');
    });

    it('suggests every status, including obsolete', () => {
        const suggested = getSuggestions('status:', { creators: [], types: [], tags: [], licenses: [] }).map(s => s.label);
        expect(suggested).toEqual(['enabled', 'disabled', 'missing', 'obsolete', 'duplicate', 'corrupt', 'removable', 'standalone']);
    });
});

describe('invertToken', () => {
    it.each([['creator:"Long Name"', '-creator:"Long Name"'], ['+tag:dress', '-tag:dress'], ['-tag:dress', 'tag:dress']])('switches %s to %s', (from, to) => {
        expect(buildQueryString([invertToken(parseSearchQuery(from).tokens[0])])).toBe(to);
    });
});
