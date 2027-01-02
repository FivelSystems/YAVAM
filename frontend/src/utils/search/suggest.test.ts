import { describe, it, expect } from 'vitest';
import { fieldsOf, SearchScope } from './fields';
import { currentChunk, getSuggestions, isUnfinished, SearchVocabulary, suggestForDraft, withOpenQuotes, withoutEnd } from './suggest';

const vocab: SearchVocabulary = {
    scope: 'library',
    found: {
        creator: ['AcidBubbles', 'dnaddr', 'shaper', 'Long Name'],
        type: ['scene', 'look', 'clothing'],
        tag: ['dress', 'hair', 'clothing'],
        license: ['cc-by', 'cc-by-sa', 'pc', 'pc-ea'],
    },
};

describe('getSuggestions', () => {
    it('suggests field names for a bare partial', () => {
        const s = getSuggestions('cr', vocab);
        expect(s[0]).toMatchObject({ kind: 'field', field: 'creator', insertText: 'creator:' });
    });

    it('suggests matching values after a field prefix', () => {
        const s = getSuggestions('creator:sh', vocab);
        expect(s).toEqual([
            { kind: 'value', field: 'creator', label: 'shaper', insertText: 'creator:shaper' },
        ]);
    });

    it('quotes values that contain spaces', () => {
        const s = getSuggestions('creator:long', vocab);
        expect(s[0].insertText).toBe('creator:"Long Name"');
    });

    it('offers static status values', () => {
        const s = getSuggestions('status:', vocab);
        expect(s.map(x => x.label)).toContain('enabled');
        expect(s.map(x => x.label)).toContain('corrupt');
    });

    it('carries the - operator into the suggestion', () => {
        const s = getSuggestions('-status:corr', vocab);
        expect(s[0].insertText).toBe('-status:corrupt');
    });

    it('surfaces direct value matches alongside fields', () => {
        const s = getSuggestions('dress', vocab);
        expect(s.some(x => x.insertText === 'tag:dress')).toBe(true);
    });

    it('suggests a category/type from a bare word without the field', () => {
        const s = getSuggestions('scen', vocab);
        expect(s.some(x => x.insertText === 'type:scene')).toBe(true);
    });

    it('suggests a creator from a bare word without the field', () => {
        const s = getSuggestions('shap', vocab);
        expect(s.some(x => x.insertText === 'creator:shaper')).toBe(true);
    });

    it('lists all searchable fields when empty', () => {
        const s = getSuggestions('', vocab);
        expect(s.map(x => x.field)).toEqual(['status', 'type', 'price', 'creator', 'rating', 'favorite', 'size', 'tag', 'license']);
    });

    it('offers libraries only while several are shown', () => {
        expect(getSuggestions('', { ...vocab, found: { ...vocab.found, library: ['Main', 'Archive'] } }).map(x => x.field)).toContain('library');
    });

    it('offers only what the VaM Hub can answer there', () => {
        const online: SearchVocabulary = { ...vocab, scope: 'online' };
        expect(getSuggestions('', online).map(x => x.field)).toEqual(['status', 'type', 'price', 'creator', 'tag']);
        expect(getSuggestions('status:', online).map(x => x.label)).toEqual(['needed', 'update']);
        expect(getSuggestions('size:', online)).toEqual([]);
    });

    it('suggests license values after the field prefix', () => {
        expect(getSuggestions('license:cc', vocab).map(x => x.insertText)).toEqual([
            'license:cc-by',
            'license:cc-by-sa',
        ]);
    });
});

// A new field or value is covered by these without being added here.
describe.each(['library', 'online'] as SearchScope[])('every fixed value of the %s', scope => {
    const crowded: SearchVocabulary = {
        scope,
        found: { creator: Array.from({ length: 300 }, (_, i) => `Creator${i}`), tag: Array.from({ length: 300 }, (_, i) => `tag${i}`) },
    };
    const withTerms = fieldsOf(scope).flatMap(({ name, definition }) => (definition.terms ? [{ name, terms: definition.terms, examples: definition.examples ?? [] }] : []));
    const everyTerm = withTerms.flatMap(({ name, terms }) => terms.map(({ value, label }) => [name, value, label] as const));

    it.each(withTerms)('$name: lists all of them', ({ name, terms, examples }) => {
        expect(getSuggestions(`${name}:`, crowded).map(s => s.label)).toEqual([...terms.map(({ value }) => value), ...examples]);
    });

    it.each(everyTerm)('%s:%s is found by its value and its name', (name, value, label) => {
        for (const typed of [`${name}:${value}`, label, label.toLowerCase(), `red ${label}`]) {
            expect(suggestForDraft(typed, crowded).map(s => s.insertText), typed).toContain(`${name}:${value}`);
        }
    });
});

describe('what is typed', () => {
    const libraries: SearchVocabulary = { ...vocab, found: { ...vocab.found, library: ['Main', 'My looks', 'My scenes'] } };
    const inserts = (draft: string) => suggestForDraft(draft, libraries).map(s => s.insertText);

    it('finds values without their field', () => {
        expect(inserts('taken')[0]).toBe('status:taken-down');
        expect(inserts('archiv')).toContain('status:taken-down');
        expect(inserts('no dep')).toContain('status:standalone');
        expect(inserts('mai')).toContain('library:Main');
        expect(inserts('cc by')).toContain('license:cc-by');
        expect(inserts('categ')).toContain('type:');
    });

    it('puts what starts with the word first', () => {
        expect(getSuggestions('creator:a', { scope: 'library', found: { creator: ['Banana', 'Apple', 'Red Apple'] } }).map(s => s.label)).toEqual(['Apple', 'Red Apple', 'Banana']);
    });

    it('replaces all words of a name, and only those', () => {
        const suggestion = suggestForDraft('red -taken down', vocab).find(s => s.insertText === '-status:taken-down')!;
        expect(withoutEnd('red -taken down', suggestion.typed)).toBe('red');
    });

    it('keeps suggesting inside quotes', () => {
        expect(currentChunk('red creator:"Long Na')).toBe('creator:"Long Na');
        expect(inserts('red creator:"Long Na')).toEqual(['creator:"Long Name"']);
        expect(currentChunk('creator:"Long Name" ')).toBe('');
    });

    it('opens quotes when a value goes on after the space', () => {
        expect(withOpenQuotes('-library:My', libraries)).toBe('-library:"My ');
        expect(withOpenQuotes('library:Main', libraries)).toBeNull();
    });

    it('knows half a value from one that is made up', () => {
        for (const half of ['status:tak', 'creator:sha', '-type:sce']) expect(isUnfinished(half, vocab), half).toBe(true);
        for (const whole of ['status:', 'status:taken-down', 'status:removable', 'creator:SHAPER', 'size:>50', 'size:500mb', 'rating:4', 'word']) expect(isUnfinished(whole, vocab), whole).toBe(false);
        expect(isUnfinished('creator:sha', { ...vocab, scope: 'online' })).toBe(false);
    });
});
