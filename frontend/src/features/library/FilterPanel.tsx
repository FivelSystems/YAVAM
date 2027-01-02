import { useFilterContext } from '../../context/FilterContext';
import { PackageGroupType } from '../../utils/packageGroup';
import { FieldName } from '../../utils/search';
import { usePackageFacets } from './packageFacets';
import { Facet, FilterSections } from './search/FilterPanelParts';
import { PanelParts } from './search/TermBar';

export type FacetMenuHandler = (e: React.MouseEvent, groupType: PackageGroupType, key: string) => void;

const BULK_ACTION_GROUPS: Partial<Record<FieldName, PackageGroupType>> = { status: 'status', type: 'type', creator: 'creator' };

interface FilterPanelProps extends PanelParts {
    onFacetContextMenu: FacetMenuHandler;
}

/** Everything that can be searched for in the library, ready to press. */
export const FilterPanel = ({ onFacetContextMenu, ...parts }: FilterPanelProps) => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    const facets = usePackageFacets();
    const openMenu = (e: React.MouseEvent, { field, value }: Facet) => {
        const groupType = BULK_ACTION_GROUPS[field];
        if (groupType) onFacetContextMenu(e, groupType, value);
    };
    return <FilterSections scope="library" facets={facets} query={searchQuery} setQuery={setSearchQuery} onContextMenu={openMenu} {...parts} />;
};
