import { RatingStars } from '../../components/ui/RatingStars';
import { useFilterContext } from '../../context/FilterContext';
import { getRating, setRating, TokenField } from '../../utils/search';
import { PackageGroupType } from '../../utils/packageGroup';
import { usePackageFacets } from './packageFacets';
import { CommonChips, Facet, FacetChips, PANEL_CLASS, Section } from './search/FilterPanelParts';
import { PanelParts } from './search/TermBar';

export type FacetMenuHandler = (e: React.MouseEvent, groupType: PackageGroupType, key: string) => void;

const BULK_ACTION_GROUPS: Partial<Record<TokenField, PackageGroupType>> = { status: 'status', type: 'type', creator: 'creator' };

interface FilterPanelProps extends PanelParts {
    onFacetContextMenu: FacetMenuHandler;
}

/** Everything that can be searched for in the library, ready to press. */
export const FilterPanel = ({ foldedTerms, onFacetContextMenu, onTypeField }: FilterPanelProps) => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    const facets = usePackageFacets();
    const rating = getRating(searchQuery);
    const query = { query: searchQuery, setQuery: setSearchQuery };
    const withMenu = {
        ...query,
        onContextMenu: (e: React.MouseEvent, { field, value }: Facet) => {
            const groupType = BULK_ACTION_GROUPS[field];
            if (groupType) onFacetContextMenu(e, groupType, value);
        },
    };

    return (
        <div className={PANEL_CLASS}>
            {foldedTerms && <Section title="Also in use">{foldedTerms}</Section>}
            <Section title="Status" fields="status:"><FacetChips facets={facets.status} {...withMenu} /></Section>
            {facets.category.length > 0 && <Section title="Category" fields="type:"><FacetChips facets={facets.category} {...withMenu} /></Section>}
            {facets.creator.length > 0 && <Section title="Creator" fields="creator:"><CommonChips facets={facets.creator} onTypeField={onTypeField} {...withMenu} /></Section>}
            <Section title="Yours" fields="rating: favorite:">
                <RatingStars value={rating} onChange={stars => setSearchQuery(setRating(searchQuery, stars === rating ? 0 : stars))} />
                <FacetChips facets={facets.favorite} {...query} />
            </Section>
            <Section title="Size" fields="size:"><FacetChips facets={facets.size} {...query} /></Section>
            {facets.tag.length > 0 && <Section title="Tag" fields="tag:"><CommonChips facets={facets.tag} onTypeField={onTypeField} {...query} /></Section>}
            <Section title="License" fields="license:"><FacetChips facets={facets.license} {...query} /></Section>
        </div>
    );
};
