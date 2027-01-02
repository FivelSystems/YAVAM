import { useMemo, useRef } from 'react';
import { usePackageContext } from '../../../context/PackageContext';
import { OnlineCounts, OnlineListing } from '../../../services/discover';
import { FieldName, fieldsOf } from '../../../utils/search';
import { SearchVocabulary } from '../../../utils/search/suggest';
import { Facet, FilterSections } from '../../library/search/FilterPanelParts';
import { TermBar } from '../../library/search/TermBar';
import { useDiscover } from '../DiscoverContext';
import { LIST_OF_STATUS } from '../onlineQuery';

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
        scope: 'online',
        found: {
            creator: unique([...packages.map(({ meta }) => meta?.creator ?? ''), ...shownCreators]).sort((a, b) => a.localeCompare(b)),
            tag: availableTags,
        },
    }), [packages, availableTags, shownCreators]);

    const facets = useMemo(() => {
        const found: Partial<Record<FieldName, string[]>> = { creator: shownCreators, tag: availableTags };
        return Object.fromEntries(fieldsOf('online').map(({ name, definition }) => {
            const terms = definition.terms ?? (found[name] ?? []).map(value => ({ value, label: value }));
            return [name, terms.map(({ value, label }): Facet => ({ field: name, value, label, count: name === 'status' ? counts?.[LIST_OF_STATUS[value]] : undefined }))];
        }));
    }, [shownCreators, availableTags, counts]);

    return (
        <TermBar
            source={{
                query, setQuery, vocab,
                label: 'the VaM Hub',
                placeholder: 'Search the VaM Hub',
                resultCount: total === null ? '' : `${total.toLocaleString()} found`,
                showLabel: total === null ? 'Show packages' : `Show ${total.toLocaleString()} ${total === 1 ? 'package' : 'packages'}`,
                waitsForTerms: true,
                isBusy: isLoading,
            }}
            inputRef={inputRef}
            renderPanel={parts => <FilterSections scope="online" facets={facets} query={query} setQuery={setQuery} {...parts} />}
        />
    );
};
