import { useCallback, useMemo, useState } from 'react';
import { STATUS_FILTERS } from '../../../constants';
import { useFilterContext } from '../../../context/FilterContext';
import { usePackageContext } from '../../../context/PackageContext';
import { PackageGroupType } from '../../../utils/packageGroup';
import { findValues } from '../../../utils/search';
import { SearchVocabulary } from '../../../utils/search/suggest';
import { FilterPanel } from '../FilterPanel';
import { countMatches } from '../packageFacets';
import { unansweredIn } from '../searchGap';
import { SidebarGroupMenu } from '../SidebarGroupMenu';
import { SearchSource, TermBar } from './TermBar';

const countPackages = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'package' : 'packages'}`;

/** The search bar of the library. */
export const SearchBar = () => {
    const { searchQuery, setSearchQuery, inputRef, filteredPkgs } = useFilterContext();
    const { packages, usageGap, takenDownGap } = usePackageContext();
    const [groupMenu, setGroupMenu] = useState<{ x: number; y: number; groupType: PackageGroupType; key: string } | null>(null);

    const vocab = useMemo<SearchVocabulary>(() => ({ scope: 'library', found: findValues(packages) }), [packages]);
    const countOf = useCallback((term: string) => (unansweredIn(term, { usageGap, takenDownGap }) ? undefined : countMatches(packages, term)), [packages, usageGap, takenDownGap]);

    const source: SearchSource = {
        query: searchQuery,
        setQuery: setSearchQuery,
        vocab,
        countOf,
        label: 'packages',
        placeholder: 'Search packages, creators or tags',
        resultCount: searchQuery.trim() ? `${filteredPkgs.length.toLocaleString()} of ${packages.length.toLocaleString()}` : countPackages(packages.length),
        showLabel: `Show ${countPackages(filteredPkgs.length)}`,
    };

    const openGroupMenu = (e: React.MouseEvent, groupType: PackageGroupType, key: string) => {
        e.preventDefault();
        setGroupMenu({ x: e.clientX, y: e.clientY, groupType, key });
    };

    return (
        <TermBar
            source={source}
            inputRef={inputRef}
            renderPanel={parts => <FilterPanel {...parts} onFacetContextMenu={openGroupMenu} />}
            onFiltersContextMenu={e => openGroupMenu(e, 'status', STATUS_FILTERS.ALL)}
        >
            {groupMenu && (
                <SidebarGroupMenu
                    anchor={groupMenu}
                    groupType={groupMenu.groupType}
                    groupKey={groupMenu.key}
                    packages={packages}
                    onClose={() => setGroupMenu(null)}
                />
            )}
        </TermBar>
    );
};
