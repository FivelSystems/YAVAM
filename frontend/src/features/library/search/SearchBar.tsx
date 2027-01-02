import { useCallback, useMemo, useState } from 'react';
import { STATUS_FILTERS } from '../../../constants';
import { useFilterContext } from '../../../context/FilterContext';
import { usePackageContext } from '../../../context/PackageContext';
import { PackageGroupType } from '../../../utils/packageGroup';
import { licenseSlug } from '../../../utils/search';
import { SearchVocabulary } from '../../../utils/search/suggest';
import { FilterPanel } from '../FilterPanel';
import { countMatches } from '../packageFacets';
import { SidebarGroupMenu } from '../SidebarGroupMenu';
import { SearchSource, TermBar } from './TermBar';

const countPackages = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'package' : 'packages'}`;

/** The search bar of the library. */
export const SearchBar = () => {
    const { searchQuery, setSearchQuery, inputRef, filteredPkgs } = useFilterContext();
    const { packages, availableTags } = usePackageContext();
    const [groupMenu, setGroupMenu] = useState<{ x: number; y: number; groupType: PackageGroupType; key: string } | null>(null);

    const vocab = useMemo<SearchVocabulary>(() => {
        const creators = Array.from(
            new Set(packages.map(p => p.meta?.creator).filter((c): c is string => !!c)),
        ).sort((a, b) => a.localeCompare(b));

        const typeSet = new Set<string>();
        packages.forEach(p => {
            if (p.categories && p.categories.length > 0) p.categories.forEach(c => typeSet.add(c));
            else if (p.type) typeSet.add(p.type);
        });

        const licenses = Array.from(new Set(packages.map(p => licenseSlug(p.licenseType)))).sort();

        return { creators, types: Array.from(typeSet).sort(), tags: availableTags, licenses, libraries: [...new Set(packages.flatMap(p => p.libraryName ?? []))] };
    }, [packages, availableTags]);
    const countOf = useCallback((term: string) => countMatches(packages, term), [packages]);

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
