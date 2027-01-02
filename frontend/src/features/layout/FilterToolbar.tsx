import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { AlertTriangle, FilePlus, RefreshCw, Square } from 'lucide-react';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useToasts } from '../../context/ToastContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { isHost } from '../../services/host';
import { addToken, clearField, hasToken } from '../../utils/search';
import { ATTENTION_STATUSES } from '../../utils/search/vocabulary';
import { useCategoryShortcuts } from '../library/categories';
import { countMatches } from '../library/packageFacets';
import { SearchBar } from '../library/search/SearchBar';
import { CategoryRow } from './CategoryRow';
import { LibrarySwitcher } from './LibrarySwitcher';
import { SortMenu } from './SortMenu';
import { ViewControls, ViewSettings } from './ViewControls';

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

/** For devices that may not scan: gets the list again as the computer knows it. */
const ReloadListButton = () => {
    const { reloadList } = usePackageContext();
    const { addToast } = useToasts();
    const [isReloading, setIsReloading] = useState(false);
    const reload = async () => {
        setIsReloading(true);
        const isLoaded = await reloadList();
        setIsReloading(false);
        addToast(isLoaded ? 'The list is up to date' : 'The list could not be loaded', isLoaded ? 'success' : 'error');
    };
    return <button onClick={() => void reload()} disabled={isReloading} aria-label="Load the list again" title="Load the list again" className={clsx(iconButton, 'disabled:opacity-40')}><RefreshCw size={18} className={clsx(isReloading && 'animate-spin')} /></button>;
};

const ScanControls = () => {
    const { loading, scanReport, refresh, cancelScan } = usePackageContext();
    const { activeLibraryPath } = useLibraryContext();
    const { canEdit } = useLibraryAccess();
    if (!canEdit(activeLibraryPath)) return <ReloadListButton />;
    if (scanReport?.state === 'running') {
        return <button onClick={() => cancelScan()} aria-label="Stop the scan" title="Stop the scan" className={clsx(iconButton, 'hover:text-danger hover:bg-danger/10')}><Square size={14} fill="currentColor" /></button>;
    }
    return <button onClick={refresh} disabled={loading} aria-label="Refresh packages" title="Refresh packages" className={clsx(iconButton, 'disabled:opacity-40')}><RefreshCw size={18} /></button>;
};

/** Other devices may have no way to drop files. In the desktop window dropping them is enough. */
const AddFilesButton = ({ onAddFiles }: { onAddFiles: () => void }) => {
    const { libraries } = useLibraryContext();
    const { canAdd, isLocked } = useLibraryAccess();
    if (isHost() || !libraries.some(path => canAdd(path) && !isLocked(path))) return null;
    return <button onClick={onAddFiles} aria-label="Add files" title="Add files" className={iconButton}><FilePlus size={18} /></button>;
};

interface FilterToolbarProps extends ViewSettings {
    onAddFiles: () => void;
}

/** Search bar, sorting and view of the package grid. Phones get a second, scrolling row that also holds the categories. */
export const FilterToolbar = ({ onAddFiles, ...view }: FilterToolbarProps) => {
    const isPhone = useIsPhone();
    const categories = useCategoryShortcuts();

    return (
        <header className="relative z-30 shrink-0">
            <div className="flex items-center gap-2 md:gap-3 px-3 md:px-6 py-2.5">
                {isPhone && <LibrarySwitcher />}
                <SearchBar />
                {isPhone && <ScanControls />}
                {!isPhone && (
                    <>
                        <AttentionButton />
                        <div className="ml-auto shrink-0 flex items-center gap-2">
                            <SortMenu />
                            <ViewControls {...view} />
                            <AddFilesButton onAddFiles={onAddFiles} />
                            <ScanControls />
                        </div>
                    </>
                )}
            </div>
            {isPhone && (
                <div className="flex items-center gap-1.5 px-3 pb-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <AttentionButton />
                    <SortMenu />
                    <AddFilesButton onAddFiles={onAddFiles} />
                    <CategoryRow {...categories} />
                    <ViewControls {...view} />
                </div>
            )}
        </header>
    );
};
