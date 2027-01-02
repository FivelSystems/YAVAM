import { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import clsx from 'clsx';
import { Compass, FolderInput, Loader2, PackageSearch } from 'lucide-react';
import { Pagination } from '../../components/common/Pagination';
import { ScreenNotice } from '../../components/common/ScreenNotice';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { Button } from '../../components/ui/Button';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { OnlineListing } from '../../services/discover';
import { lastPage } from '../../utils/pagination';
import { ONLINE_STATUS_TERMS } from '../../utils/search/vocabulary';
import { ViewSettings } from '../layout/ViewControls';
import { GRID_CLASS, gridColumns, LIST_CLASS } from '../library/components/card/cardShape';
import { CardPrivacy } from '../library/components/card/cardTypes';
import { DiscoverToolbar } from './components/DiscoverToolbar';
import { GoOnlineButton } from './components/GoOnlineButton';
import { HubTrouble } from './components/HubTrouble';
import { OnlineCard } from './components/OnlineCard';
import { OnlineDetailsPanel } from './components/OnlineDetailsPanel';
import { OnlineSelectionBar } from './components/OnlineSelectionBar';
import { isInstallable, isInstalled } from './describeListing';
import { useDiscover } from './DiscoverContext';
import { useDownloading, useListingActions } from './useListingActions';
import { useOnlinePage } from './useOnlinePage';
import { useOnlineSelection } from './useOnlineSelection';

const NO_LISTINGS: OnlineListing[] = [];

/** Asks before YAVAM contacts the VaM Hub for the first time. */
const GoOnline = () => (
    <ScreenNotice Icon={Compass} title="Find packages online">
        <p>Look through the VaM Hub without leaving YAVAM, get missing dependencies and see what has a newer version.</p>
        <p className="text-muted">The Hub sees what you search for and the names of packages YAVAM looks up. About once a day those are the packages in your libraries that it lists itself. Nothing is downloaded until you choose it.</p>
        <GoOnlineButton />
    </ScreenNotice>
);

interface DiscoverScreenProps {
    view: ViewSettings;
    privacy: CardPrivacy;
}

const Results = ({ view, privacy }: DiscoverScreenProps) => {
    const { activeLibraryPath } = useLibraryContext();
    const { itemsPerPage } = useFilterContext();
    const { query, search } = useDiscover();
    const isPhone = useIsPhone();
    const actions = useListingActions();
    const downloading = useDownloading();
    const { page, shownQuery, error, counts, isLoading, retry } = useOnlinePage(search, activeLibraryPath, itemsPerPage, true);
    const [menu, setMenu] = useState<{ targets: OnlineListing[]; anchor: { x: number; y: number } | null } | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => { scrollRef.current?.scrollTo?.({ top: 0 }); }, [shownQuery]);

    const listings = page?.listings ?? NO_LISTINGS;
    const pages = page ? lastPage(page.total, page.perPage) : search.page;
    const { openId, selectedIds, selected, isSelecting, click, toggle, navigate, canStep, goToPage, clearSelection, selectPage } = useOnlineSelection(listings, { page: search.page, lastPage: pages, isLoading }, actions);
    const hasPages = page !== null && !error && pages > 1;
    const isList = search.lists.length > 0;
    const installable = isList && actions.canInstall ? listings.filter(listing => isInstallable(listing) && !downloading.has(listing.fileName.toLowerCase())) : [];
    const fromCreatorCount = installable.length > 0 ? listings.filter(listing => !listing.canDownload && !isInstalled(listing)).length : 0;
    const showMenu = (listing: OnlineListing, anchor: { x: number; y: number } | null) => 
        setMenu({ targets: isSelecting && selectedIds.has(listing.id) ? selected : [listing], anchor: isPhone ? null : anchor });

    const content = (() => {
        if (error) return <HubTrouble error={error} onRetry={() => void retry()} />;
        if (!page) return <div role="status" aria-label="Asking the VaM Hub" className="h-full grid place-content-center"><Loader2 size={28} className="animate-spin text-accent-text" /></div>;
        if (listings.length === 0) {
            const isUnfiltered = ONLINE_STATUS_TERMS.some(({ value }) => query === `status:${value}`);
            return (
                <ScreenNotice Icon={PackageSearch} title={!isUnfiltered ? 'Nothing found' : search.lists.includes('updates') ? 'Everything is up to date' : 'Nothing is missing'}>
                    <p>{isUnfiltered ? 'The VaM Hub has nothing else for this library.' : 'Try other words or filters, or fewer of them.'}</p>
                </ScreenNotice>
            );
        }
        return (
            <div
                className={clsx(view.viewMode === 'list' ? LIST_CLASS : GRID_CLASS, 'transition-opacity', isLoading && 'opacity-50')}
                style={view.viewMode === 'grid' ? { gridTemplateColumns: gridColumns(isPhone, view.gridSize) } : undefined}
            >
                {listings.map(listing => (
                    <OnlineCard
                        key={listing.id}
                        listing={listing}
                        viewMode={view.viewMode}
                        privacy={privacy}
                        isOpen={listing.id === openId}
                        isChecked={isSelecting && selectedIds.has(listing.id)}
                        isSelecting={isSelecting}
                        isDownloading={listing.fileName !== '' && downloading.has(listing.fileName.toLowerCase())}
                        actions={actions}
                        onClick={e => click(listing.id, e)}
                        onToggleSelected={() => toggle(listing.id)}
                        onShowMenu={anchor => showMenu(listing, anchor)}
                    />
                ))}
            </div>
        );
    })();

    return (
        <>
            <DiscoverToolbar
                view={view}
                listings={listings}
                counts={counts}
                total={page?.total ?? null}
                isLoading={isLoading && !error}
                bulkAction={installable.length > 1 && (
                    <>
                        <Button size="sm" className="h-9 shrink-0" onClick={() => actions.install(installable)}><FolderInput size={15} />Install these {installable.length.toLocaleString()}…</Button>
                        {fromCreatorCount > 0 && <span className="shrink-0 text-[13px] text-soft">{fromCreatorCount.toLocaleString()} only from {fromCreatorCount === 1 ? 'its creator' : 'their creators'}</span>}
                    </>
                )}
            />
            <div className="flex-1 flex overflow-hidden relative">
                <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                    <div ref={scrollRef} className="flex-1 overflow-auto custom-scrollbar [mask-image:linear-gradient(#000_calc(100%-28px),transparent)]">{content}</div>
                    {(hasPages || isSelecting) && (
                        <div className="relative z-10 shrink-0 flex flex-col gap-2 px-3 py-1 md:px-6 md:pt-2 md:pb-3.5">
                            {isSelecting && (
                                <OnlineSelectionBar
                                    selected={selected}
                                    privacy={privacy}
                                    actions={actions}
                                    onSelectPage={listings.some(({ id }) => !selectedIds.has(id)) ? selectPage : undefined}
                                    onShowMenu={e => setMenu({ targets: selected, anchor: isPhone ? null : { x: e.clientX, y: e.clientY } })}
                                    onClear={clearSelection}
                                />
                            )}
                            {hasPages && <Pagination currentPage={search.page} totalItems={page.total} itemsPerPage={page.perPage} onChange={goToPage} />}
                        </div>
                    )}
                </div>
                <AnimatePresence>
                    {openId && (
                        <OnlineDetailsPanel
                            id={openId}
                            listing={listings.find(({ id }) => id === openId)}
                            privacy={privacy}
                            downloading={downloading}
                            actions={actions}
                            onPrevious={canStep(-1) ? () => navigate(-1, false) : undefined}
                            onNext={canStep(1) ? () => navigate(1, false) : undefined}
                            onClose={clearSelection}
                            onShowMenu={showMenu}
                        />
                    )}
                </AnimatePresence>
            </div>
            <ActionMenu
                isOpen={menu !== null}
                title={!menu ? '' : menu.targets.length !== 1 ? `${menu.targets.length.toLocaleString()} packages` : privacy.hidePackageNames ? 'Hidden name' : menu.targets[0].title}
                groups={menu ? actions.menuFor(menu.targets, isSelecting ? undefined : ({ id }) => toggle(id)) : []}
                anchor={menu?.anchor ?? null}
                onClose={() => setMenu(null)}
            />
        </>
    );
};

/** The library screen, pointed at the VaM Hub: the same grid, search and side panel. */
export const DiscoverScreen = (props: DiscoverScreenProps) => {
    const { isOnline } = useDiscover();
    if (isOnline === null) return null;
    return isOnline ? <Results {...props} /> : <GoOnline />;
};
