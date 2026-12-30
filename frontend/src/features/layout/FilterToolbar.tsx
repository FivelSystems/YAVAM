import { useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { AlertTriangle, LayoutGrid, List, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { ScanProgressBar } from '../../components/common/ScanProgressBar';
import { Popover } from '../../components/ui/Popover';
import { STATUS_FILTERS } from '../../constants';
import { useFilterContext } from '../../context/FilterContext';
import { useKeybindSubscription } from '../../context/KeybindContext';
import { usePackageContext } from '../../context/PackageContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { addToken, clearField, hasToken, parseSearchQuery } from '../../utils/search';
import { CATEGORIES, useCategoryShortcuts } from '../library/categories';
import { FilterPanel } from '../library/FilterPanel';
import { ATTENTION_STATUSES, needsAttention } from '../library/packageFacets';
import { ActiveFilters } from '../library/search/ActiveFilters';
import { SearchBar } from '../library/search/SearchBar';
import { SidebarGroupMenu, SidebarGroupType } from '../library/SidebarGroupMenu';
import { LibrarySwitcher } from './LibrarySwitcher';
import { SortMenu } from './SortMenu';

const GRID_SIZE_PX = { min: 100, max: 300, step: 10 };

type ViewMode = 'grid' | 'list';

interface FilterToolbarProps {
    viewMode: ViewMode;
    setViewMode: (val: ViewMode) => void;
    gridSize: number;
    setGridSize: (val: number) => void;
}

const iconButton = 'w-10 h-10 shrink-0 grid place-items-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 transition-colors';

const ResultCount = () => {
    const { packages } = usePackageContext();
    const { filteredPkgs, searchQuery } = useFilterContext();
    const total = `${packages.length.toLocaleString()} ${packages.length === 1 ? 'package' : 'packages'}`;
    return (
        <span aria-live="polite" className="text-xs text-gray-400 whitespace-nowrap tabular-nums">
            {searchQuery.trim() ? `${filteredPkgs.length.toLocaleString()} of ${total}` : total}
        </span>
    );
};

const FiltersButton = () => {
    const { packages } = usePackageContext();
    const { searchQuery } = useFilterContext();
    const [isOpen, setIsOpen] = useState(false);
    const [groupMenu, setGroupMenu] = useState<{ x: number; y: number; groupType: SidebarGroupType; key: string } | null>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const filterCount = parseSearchQuery(searchQuery).tokens.filter(t => t.field !== 'text').length;

    useKeybindSubscription('toggle_sidebar', e => {
        // The default key is Tab, which moves between the controls while the panel has focus.
        if (isOpen && wrapperRef.current?.contains(document.activeElement)) return;
        e.preventDefault();
        setIsOpen(!isOpen);
    }, [isOpen]);

    const openGroupMenu = (e: React.MouseEvent, groupType: SidebarGroupType, key: string) => {
        e.preventDefault();
        setGroupMenu({ x: e.clientX, y: e.clientY, groupType, key });
    };

    return (
        <div ref={wrapperRef} className="relative shrink-0">
            <button
                ref={triggerRef}
                onClick={() => setIsOpen(!isOpen)}
                onContextMenu={e => openGroupMenu(e, 'status', STATUS_FILTERS.ALL)}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={filterCount > 0 ? `Filters, ${filterCount} active` : 'Filters'}
                title="Filters. Right-click for actions on all packages."
                className={clsx(
                    'relative h-11 md:h-10 px-3 inline-flex items-center gap-2 rounded-lg text-sm font-medium transition-colors',
                    filterCount > 0 || isOpen ? 'bg-blue-600/20 text-blue-300 hover:bg-blue-600/30' : 'bg-gray-700 text-gray-300 hover:bg-gray-600 hover:text-white',
                )}
            >
                <SlidersHorizontal size={17} />
                <span className="hidden md:inline">Filters</span>
                {filterCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-blue-600 text-white text-[11px] tabular-nums max-md:absolute max-md:-top-1 max-md:-right-1">{filterCount}</span>
                )}
            </button>
            <Popover isOpen={isOpen} title="Filters" onClose={() => setIsOpen(false)} triggerRef={triggerRef} align="right" className="w-[420px]">
                <FilterPanel onFacetContextMenu={openGroupMenu} onClose={() => setIsOpen(false)} />
            </Popover>
            {/* Outside the panel, because pressing a menu item closes the panel first. */}
            {groupMenu && (
                <SidebarGroupMenu
                    anchor={groupMenu}
                    groupType={groupMenu.groupType}
                    groupKey={groupMenu.key}
                    packages={packages}
                    onClose={() => setGroupMenu(null)}
                />
            )}
        </div>
    );
};

/** Gathers every package with a problem. Absent while there are none. */
const AttentionButton = () => {
    const { packages } = usePackageContext();
    const { searchQuery, setSearchQuery } = useFilterContext();
    const total = useMemo(() => packages.filter(needsAttention).length, [packages]);
    if (total === 0) return null;

    const isOn = ATTENTION_STATUSES.every(status => hasToken(searchQuery, 'status', status));
    // Statuses add up, so any other picked one would dilute the result.
    const queryWithoutStatus = clearField(searchQuery, 'status');
    const toggle = () => setSearchQuery(isOn ? queryWithoutStatus : ATTENTION_STATUSES.reduce((query, status) => addToken(query, 'status', status), queryWithoutStatus));

    return (
        <button
            onClick={toggle}
            aria-pressed={isOn}
            aria-label={`${total.toLocaleString()} need attention`}
            title="Missing dependencies, version conflicts, duplicates and corrupt packages"
            className={clsx(
                'h-10 px-3 shrink-0 inline-flex items-center gap-1.5 rounded-lg border text-sm transition-colors',
                isOn ? 'bg-yellow-500 border-yellow-400 text-gray-900' : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/20',
            )}
        >
            <AlertTriangle size={15} />
            <span className="tabular-nums">{total.toLocaleString()}</span>
            <span className="hidden min-[1100px]:inline">need attention</span>
        </button>
    );
};

const ViewToggle = ({ viewMode, setViewMode }: Pick<FilterToolbarProps, 'viewMode' | 'setViewMode'>) => (
    <div role="group" aria-label="View" className="shrink-0 flex items-center gap-1 bg-gray-700 p-1 rounded-lg">
        {([['grid', 'Grid view', LayoutGrid], ['list', 'List view', List]] as const).map(([mode, label, Icon]) => (
            <button
                key={mode}
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
                aria-label={label}
                title={label}
                className={clsx('p-1.5 rounded transition-colors', viewMode === mode ? 'bg-gray-600 text-white shadow' : 'text-gray-400 hover:text-gray-200')}
            >
                <Icon size={18} />
            </button>
        ))}
    </div>
);

const ScanControls = () => {
    const { loading, scanStages, scanPackages, cancelScan } = usePackageContext();
    if (!loading) {
        return <button onClick={() => scanPackages()} aria-label="Refresh packages" title="Refresh packages" className={iconButton}><RefreshCw size={18} /></button>;
    }
    return (
        <div className="shrink-0 flex items-center gap-1">
            <ScanProgressBar stages={scanStages} variant="circular" />
            <button onClick={() => cancelScan()} aria-label="Cancel scan" title="Cancel scan" className={clsx(iconButton, 'hover:text-red-500 hover:bg-red-500/10')}><X size={18} /></button>
        </div>
    );
};

const CategoryRow = () => {
    const { isActive, isShowingAll, pick, showAll } = useCategoryShortcuts();
    const chip = (isOn: boolean) => clsx('h-10 px-3 shrink-0 inline-flex items-center gap-1.5 rounded-lg text-sm transition-colors', isOn ? 'bg-blue-600 text-white' : 'bg-gray-700/60 text-gray-300');
    return (
        <div role="group" aria-label="Categories" className="flex gap-1.5">
            <button aria-pressed={isShowingAll} onClick={showAll} className={chip(isShowingAll)}>All</button>
            {CATEGORIES.map(({ type, label, Icon }) => (
                <button key={type} aria-pressed={isActive(type)} onClick={() => pick(type)} className={chip(isActive(type))}><Icon size={15} />{label}</button>
            ))}
        </div>
    );
};

/** Search, filters, sorting and view of the package grid. Phones get a second, scrolling row that also holds the categories. */
export const FilterToolbar = ({ viewMode, setViewMode, gridSize, setGridSize }: FilterToolbarProps) => {
    const isPhone = useIsPhone();
    const view = <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />;

    return (
        <header className="relative z-30 shrink-0 bg-gray-800 border-b border-gray-700 shadow-md">
            <div className="flex items-center gap-2 px-3 md:px-4 py-3">
                {isPhone && <LibrarySwitcher />}
                <SearchBar trailing={!isPhone && <ResultCount />} />
                <FiltersButton />
                {!isPhone && (
                    <>
                        <AttentionButton />
                        <div className="ml-auto shrink-0 flex items-center gap-2">
                            <SortMenu />
                            {view}
                            {viewMode === 'grid' && (
                                <input
                                    type="range"
                                    {...GRID_SIZE_PX}
                                    value={gridSize}
                                    onChange={e => setGridSize(Number(e.target.value))}
                                    aria-label="Image size"
                                    title="Image size"
                                    className="hidden min-[1100px]:block w-24 h-2 rounded-lg appearance-none cursor-pointer bg-gray-700 accent-blue-500"
                                />
                            )}
                            <ScanControls />
                        </div>
                    </>
                )}
            </div>
            {isPhone && (
                <div className="flex items-center gap-1.5 px-3 pb-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <AttentionButton />
                    <SortMenu />
                    <CategoryRow />
                    {view}
                    <ScanControls />
                </div>
            )}
            <ActiveFilters />
        </header>
    );
};
