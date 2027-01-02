import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldName, fieldsOf, parseSearchQuery, SearchScope } from '../../../utils/search';
import { getSuggestions } from '../../../utils/search/suggest';
import { readOnlineFilters } from '../../discover/onlineQuery';
import { Facet, FilterSections } from './FilterPanelParts';

const sampleOf = (scope: SearchScope, name: FieldName) => fieldsOf(scope).find(field => field.name === name)?.definition.terms?.[0].value ?? 'Sample';
const facetsOf = (scope: SearchScope) => Object.fromEntries(fieldsOf(scope).map(({ name }): [string, Facet[]] => [name, [{ field: name, value: sampleOf(scope, name), label: `Some ${name}`, count: 1 }]]));
const show = (scope: SearchScope, query = '', facets = facetsOf(scope)) => {
    const setQuery = vi.fn(), onTypeField = vi.fn();
    render(<FilterSections scope={scope} facets={facets} query={query} setQuery={setQuery} foldedTerms={null} onTypeField={onTypeField} />);
    return { setQuery, onTypeField };
};
const everyField = (['library', 'online'] as const).flatMap(scope => fieldsOf(scope).map(({ name }) => [scope, name] as const));

describe('the list of fields', () => {
    afterEach(cleanup);

    it.each(everyField)('%s: %s can be typed, is suggested and can be pressed', (scope, name) => {
        const value = sampleOf(scope, name);
        expect(parseSearchQuery(`${name}:${value}`).tokens[0]).toMatchObject({ field: name, value: value.toLowerCase() });
        expect(getSuggestions('', { scope, found: { library: ['Sample'] } }).map(({ field }) => field)).toContain(name);

        const { setQuery } = show(scope);
        fireEvent.click(screen.getByRole('button', { name: `Some ${name}, 1` }));
        expect(setQuery).toHaveBeenCalledWith(`${name}:${value}`);
    });

    it.each(fieldsOf('online').map(({ name }) => name))('the question to the VaM Hub contains %s', name => {
        const nothing = readOnlineFilters('');
        expect(readOnlineFilters(`${name}:${sampleOf('online', name)}`)).not.toEqual(nothing);
        expect(readOnlineFilters(`-${name}:${sampleOf('online', name)}`)).not.toEqual(nothing);
    });

    it('leaves out what no package has, unless it is in use', () => {
        const facets = { price: [{ field: 'price' as const, value: 'paid', label: 'Paid', count: 0 }] };
        show('library', '', facets);
        expect(screen.queryByRole('region', { name: 'Price' })).toBeNull();
        cleanup();
        show('library', '-price:paid', facets);
        expect(within(screen.getByRole('region', { name: 'Price' })).getByRole('button', { name: 'Not Paid, 0' })).toBeTruthy();
    });

    it('lets sizes be typed', () => {
        const { onTypeField } = show('library');
        fireEvent.click(screen.getByRole('button', { name: 'Type a size…' }));
        expect(onTypeField).toHaveBeenCalledWith('size');
    });
});
