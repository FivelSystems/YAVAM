import { useMemo, useRef } from 'react';
import { usePackageContext } from '../../../context/PackageContext';
import { OnlineCounts, OnlineListing } from '../../../services/discover';
import { SearchableField, SearchVocabulary } from '../../../utils/search/suggest';
import { ONLINE_STATUS_TERMS, PRICE_TERMS } from '../../../utils/search/vocabulary';
import { CommonChips, Facet, FacetChips, PANEL_CLASS, Section } from '../../library/search/FilterPanelParts';
import { PanelParts, TermBar } from '../../library/search/TermBar';
import { useDiscover } from '../DiscoverContext';
import { LIST_OF_STATUS } from '../onlineQuery';

/** The categories the VaM Hub has, by the names they have in the library. */
const TYPES = ['Look', 'Scene', 'Clothing', 'Hair', 'Pose', 'Asset', 'Plugin', 'Morph', 'Skin', 'Texture', 'Sound', 'Environment', 'Animation'];

const FIELDS: SearchableField[] = [
    { field: 'creator', hint: 'filter by creator' },
    { field: 'type', hint: 'scene, look, clothing…' },
    { field: 'tag', hint: 'filter by tag' },
    { field: 'status', hint: 'needed, update' },
    { field: 'price', hint: 'free, paid, early-access' },
];

const facetsOf = (field: Facet['field'], values: readonly { value: string; label: string }[]): Facet[] => values.map(({ value, label }) => ({ field, value, label }));
const plain = (values: string[]) => values.map(value => ({ value, label: value }));
const TYPE_FACETS = facetsOf('type', plain(TYPES));
const PRICE_FACETS = facetsOf('price', PRICE_TERMS);
const unique = (values: string[]) => [...new Map(values.filter(Boolean).map(value => [value.toLowerCase(), value])).values()];

interface OnlineSearchBarProps {
    listings: OnlineListing[];
    counts: OnlineCounts | null;
    total: number | null;
    isLoading: boolean;
}

/** The library's search bar, for what is on the VaM Hub. */
export const OnlineSearchBar = ({ listings, counts, total, isLoading }: OnlineSearchBarProps) => {
    const { query, setQuery } = useDiscover();
    const { packages, availableTags } = usePackageContext();
    const inputRef = useRef<HTMLInputElement>(null);

    const shownCreators = useMemo(() => unique(listings.map(({ creator }) => creator)), [listings]);
    const vocab = useMemo<SearchVocabulary>(() => ({
        creators: unique([...packages.map(({ meta }) => meta?.creator ?? ''), ...shownCreators]).sort((a, b) => a.localeCompare(b)),
        types: TYPES,
        tags: availableTags,
        licenses: [],
        fields: FIELDS,
        statuses: ONLINE_STATUS_TERMS.map(({ value }) => value),
    }), [packages, availableTags, shownCreators]);

    const found = total === null ? '' : `${total.toLocaleString()} found`;
    const renderPanel = ({ foldedTerms, onTypeField }: PanelParts) => {
        const edits = { query, setQuery };
        const statuses = ONLINE_STATUS_TERMS.map(({ value, label }): Facet => ({ field: 'status', value, label, count: counts?.[LIST_OF_STATUS[value]] }));
        return (
            <div className={PANEL_CLASS}>
                {foldedTerms && <Section title="Also in use">{foldedTerms}</Section>}
                <Section title="Status" fields="status:"><FacetChips facets={statuses} {...edits} /></Section>
                <Section title="Price" fields="price:"><FacetChips facets={PRICE_FACETS} {...edits} /></Section>
                <Section title="Category" fields="type:"><FacetChips facets={TYPE_FACETS} {...edits} /></Section>
                {shownCreators.length > 0 && <Section title="Creator" fields="creator:"><CommonChips facets={facetsOf('creator', plain(shownCreators))} typeLabel="Type another…" onTypeField={onTypeField} {...edits} /></Section>}
                {availableTags.length > 0 && <Section title="Tag" fields="tag:"><CommonChips facets={facetsOf('tag', plain(availableTags))} typeLabel="Type another…" onTypeField={onTypeField} {...edits} /></Section>}
            </div>
        );
    };

    return (
        <TermBar
            source={{
                query, setQuery, vocab,
                label: 'the VaM Hub',
                placeholder: 'Search the VaM Hub',
                resultCount: found,
                showLabel: total === null ? 'Show packages' : `Show ${total.toLocaleString()} ${total === 1 ? 'package' : 'packages'}`,
                waitsForTerms: true,
                isBusy: isLoading,
            }}
            inputRef={inputRef}
            renderPanel={renderPanel}
        />
    );
};
