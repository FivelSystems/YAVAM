import { describe, it, expect } from 'vitest';
import { getSuggestions, SearchVocabulary } from './suggest';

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
