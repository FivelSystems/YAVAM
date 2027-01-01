import { useMemo } from 'react';
import clsx from 'clsx';
import { AlertTriangle, LayoutGrid, List, RefreshCw, Square } from 'lucide-react';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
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

const iconButton = 'w-10 h-10 shrink-0 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10 transition duration-200 ease-spring playful:hover:scale-110';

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
                'h-9 px-3.5 shrink-0 inline-flex items-center gap-1.5 rounded-xl text-sm font-bold transition-colors',
                isOn ? 'bg-warning text-status-ink' : 'bg-warning/15 text-warning hover:bg-warning/25',
            )}
        >
            <AlertTriangle size={15} />
            <span className="tabular-nums">{total.toLocaleString()}</span>
            <span className="hidden min-[1280px]:inline">need attention</span>
        </button>
    );
};

const ViewToggle = ({ viewMode, setViewMode }: Pick<FilterToolbarProps, 'viewMode' | 'setViewMode'>) => (
    <div role="group" aria-label="View" className="shrink-0 flex items-center gap-0.5 bg-content/10 p-1 rounded-xl">
        {([['grid', 'Grid view', LayoutGrid], ['list', 'List view', List]] as const).map(([mode, label, Icon]) => (
            <button
                key={mode}
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
                aria-label={label}
                title={label}
                className={clsx('px-2.5 h-8 rounded-lg transition-colors', viewMode === mode ? 'bg-accent text-accent-ink' : 'text-soft hover:text-content')}
            >
                <Icon size={17} />
            </button>
        ))}
    </div>
);

const ScanControls = () => {
    const { loading, scanReport, refresh, cancelScan } = usePackageContext();
    const { activeLibraryPath } = useLibraryContext();
    const { canEdit } = useLibraryAccess();
    if (!canEdit(activeLibraryPath)) return null;
    if (scanReport?.state === 'running') {
        return <button onClick={() => cancelScan()} aria-label="Stop the scan" title="Stop the scan" className={clsx(iconButton, 'hover:text-danger hover:bg-danger/10')}><Square size={14} fill="currentColor" /></button>;
    }
    return <button onClick={refresh} disabled={loading} aria-label="Refresh packages" title="Refresh packages" className={clsx(iconButton, 'disabled:opacity-40')}><RefreshCw size={18} /></button>;
};

const CategoryRow = () => {
    const { isActive, isShowingAll, pick, showAll } = useCategoryShortcuts();
    const chip = (isOn: boolean) => clsx('h-9 px-3.5 shrink-0 inline-flex items-center gap-1.5 rounded-xl font-display text-sm transition-colors', isOn ? 'bg-content text-inverse font-semibold' : 'bg-content/5 text-soft');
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
        <header className="relative z-30 shrink-0">
            <div className="flex items-center gap-2 md:gap-3 px-3 md:px-6 py-2.5">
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
                                    className="hidden min-[1280px]:block w-24 cursor-pointer"
                                />
                            )}
                            <ScanControls />
                        </div>
                    </>
                )}
            </div>
            {isPhone && (
                <div className="flex items-center gap-1.5 px-3 pb-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
