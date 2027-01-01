import clsx from 'clsx';
import { Search } from 'lucide-react';
import { RatingStars } from '../../components/ui/RatingStars';
import { useFilterContext } from '../../context/FilterContext';
import { buildQueryString, getRating, hasToken, parseSearchQuery, setRating, TokenField, toggleToken } from '../../utils/search';
import { PackageGroupType } from '../../utils/packageGroup';
import { Facet, usePackageFacets } from './packageFacets';
import { termTone } from './search/SearchTerm';

/** Creators and tags beyond this are found by typing. */
const COMMON_VALUES = 8;

export type FacetMenuHandler = (e: React.MouseEvent, groupType: PackageGroupType, key: string) => void;

const BULK_ACTION_GROUPS: Partial<Record<TokenField, PackageGroupType>> = { status: 'status', type: 'type', creator: 'creator' };
const chipShape = 'h-9 md:h-7 px-2.5 inline-flex items-center gap-1.5 rounded-xl border text-sm md:text-[13px] font-bold transition-colors';

const countTone = (tone: Facet['tone']) =>
    tone === 'error' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-soft';

const Section = ({ title, fields, children }: { title: string; fields?: string; children: React.ReactNode }) => (
    <section aria-label={title} className="grid gap-2 md:grid-cols-[88px_minmax(0,1fr)] md:gap-3">
        <h3 className="max-md:flex items-baseline gap-2 md:pt-0.5 text-[15px] font-medium text-content">
            {title}
            {fields && <code className="block text-[11px] leading-4 font-normal text-muted">{fields}</code>}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </section>
);

interface FilterPanelProps {
    /** Terms that did not fit in the bar. */
    foldedTerms: React.ReactNode;
    onFacetContextMenu: FacetMenuHandler;
    /** Puts `field:` into the bar, to type the rest. */
    onTypeField: (field: TokenField) => void;
}

/** Everything that can be searched for, ready to press. It only writes terms into the search bar. */
export const FilterPanel = ({ foldedTerms, onFacetContextMenu, onTypeField }: FilterPanelProps) => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    const facets = usePackageFacets();
    const rating = getRating(searchQuery);
    const { tokens } = parseSearchQuery(searchQuery);

    const renderChip = ({ field, value, label, count, tone }: Facet) => {
        const isOn = hasToken(searchQuery, field, value);
        const exclusion = tokens.find(t => t.op === 'exclude' && t.field === field && t.value === value.toLowerCase());
        // A value that just emptied out stays while it is filtered by, or nothing here could switch it off (#53).
        if (count === 0 && !isOn && !exclusion) return null;
        const groupType = BULK_ACTION_GROUPS[field];
        return (
            <button
                key={value}
                type="button"
                aria-pressed={isOn}
                aria-label={`${exclusion ? 'Not ' : ''}${label}, ${count.toLocaleString()}`}
                title={`${exclusion ? '-' : ''}${field}:${value}`}
                onClick={() => setSearchQuery(exclusion ? buildQueryString(tokens.filter(t => t !== exclusion)) : toggleToken(searchQuery, field, value))}
                onContextMenu={groupType && count > 0 ? e => onFacetContextMenu(e, groupType, value) : undefined}
                className={clsx(chipShape, isOn || exclusion ? termTone(!!exclusion) : 'bg-content/10 border-transparent text-content hover:bg-content/15')}
            >
                {exclusion && '− '}{label}
                <span className={clsx('tabular-nums', !isOn && !exclusion && countTone(tone))}>{count.toLocaleString()}</span>
            </button>
        );
    };

    const renderCommon = (list: Facet[]) => (
        <>
            {list.filter((facet, index) => index < COMMON_VALUES || hasToken(searchQuery, facet.field, facet.value)).map(renderChip)}
            {list.length > COMMON_VALUES && (
                <button type="button" onClick={() => onTypeField(list[0].field)} className={clsx(chipShape, 'border-line-strong text-accent-text hover:bg-content/10')}>
                    <Search size={12} /> Type one of {list.length.toLocaleString()}…
                </button>
            )}
        </>
    );

    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar grid content-start gap-4 p-5">
            {foldedTerms && <Section title="Also in use">{foldedTerms}</Section>}
            <Section title="Status" fields="status:">{facets.status.map(renderChip)}</Section>
            {facets.category.length > 0 && <Section title="Category" fields="type:">{facets.category.map(renderChip)}</Section>}
            {facets.creator.length > 0 && <Section title="Creator" fields="creator:">{renderCommon(facets.creator)}</Section>}
            <Section title="Yours" fields="rating: favorite:">
                <RatingStars value={rating} onChange={stars => setSearchQuery(setRating(searchQuery, stars === rating ? 0 : stars))} />
                {facets.favorite.map(renderChip)}
            </Section>
            <Section title="Size" fields="size:">{facets.size.map(renderChip)}</Section>
            {facets.tag.length > 0 && <Section title="Tag" fields="tag:">{renderCommon(facets.tag)}</Section>}
            <Section title="License" fields="license:">{facets.license.map(renderChip)}</Section>
        </div>
    );
};
