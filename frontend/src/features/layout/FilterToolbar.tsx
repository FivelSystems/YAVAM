import { useMemo } from 'react';
import clsx from 'clsx';
import { AlertTriangle, LayoutGrid, List, RefreshCw, X } from 'lucide-react';
import { ScanProgressBar } from '../../components/common/ScanProgressBar';
import { useFilterContext } from '../../context/FilterContext';
import { usePackageContext } from '../../context/PackageContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { addToken, clearField, hasToken } from '../../utils/search';
import { ATTENTION_STATUSES } from '../../utils/search/vocabulary';
import { CATEGORIES, useCategoryShortcuts } from '../library/categories';
import { countMatches } from '../library/packageFacets';
import { SearchBar } from '../library/search/SearchBar';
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

/** Gathers every package with a problem. Absent while there are none. */
const AttentionButton = () => {
    const { packages } = usePackageContext();
    const { searchQuery, setSearchQuery } = useFilterContext();
    const total = useMemo(() => countMatches(packages, ATTENTION_STATUSES.map(status => `status:${status}`).join(' ')), [packages]);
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
            title="Missing dependencies, obsolete versions, duplicates and corrupt packages"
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
                <button key={type} aria-pressed={isActive(type)} onClick={e => pick(type, e)} className={chip(isActive(type))}><Icon size={15} />{label}</button>
            ))}
        </div>
    );
};

/** Search bar, sorting and view of the package grid. Phones get a second, scrolling row that also holds the categories. */
export const FilterToolbar = ({ viewMode, setViewMode, gridSize, setGridSize }: FilterToolbarProps) => {
    const isPhone = useIsPhone();
    const view = <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />;

    return (
        <header className="relative z-30 shrink-0 bg-gray-800 border-b border-gray-700 shadow-md">
            <div className="flex items-center gap-2 px-3 md:px-4 py-3">
                {isPhone && <LibrarySwitcher />}
                <SearchBar />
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
        </header>
    );
};
