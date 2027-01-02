import { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import clsx from 'clsx';
import { CloudOff, Compass, FolderInput, Loader2, PackageSearch } from 'lucide-react';
import { Pagination } from '../../components/common/Pagination';
import { ScreenNotice } from '../../components/common/ScreenNotice';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { Button } from '../../components/ui/Button';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { isHubDown, OnlineListing } from '../../services/discover';
import { isHost } from '../../services/host';
import { describeBackendError } from '../../utils/passwordRules';
import { ViewSettings } from '../layout/ViewControls';
import { GRID_CLASS, gridColumns, LIST_CLASS } from '../library/components/card/cardShape';
import { CardPrivacy } from '../library/components/card/cardTypes';
import { DiscoverToolbar } from './components/DiscoverToolbar';
import { OnlineCard } from './components/OnlineCard';
import { OnlineDetailsPanel } from './components/OnlineDetailsPanel';
import { isInstallable } from './describeListing';
import { useDiscover } from './DiscoverContext';
import { useDownloading, useListingActions } from './useListingActions';
import { useOnlinePage } from './useOnlinePage';

/** Asks before YAVAM contacts the VaM Hub for the first time. */
const GoOnline = () => {
    const { switchOnline } = useDiscover();
    return (
        <ScreenNotice Icon={Compass} title="Find packages online">
            <p>Look through the VaM Hub without leaving YAVAM, get missing dependencies and see what has a newer version.</p>
            <p className="text-muted">The Hub sees what you search for and the names of packages YAVAM looks up. Nothing is downloaded until you choose it.</p>
            {isHost() ? <Button onClick={() => void switchOnline(true)}>Go online</Button> : <p>Turn it on at the computer first.</p>}
        </ScreenNotice>
    );
};

interface DiscoverScreenProps {
    view: ViewSettings;
    privacy: CardPrivacy;
}

const Results = ({ view, privacy }: DiscoverScreenProps) => {
    const { activeLibraryPath } = useLibraryContext();
    const { itemsPerPage } = useFilterContext();
    const { search, change, openId, open } = useDiscover();
    const isPhone = useIsPhone();
    const actions = useListingActions();
    const downloading = useDownloading();
    const { page, error, counts, isLoading, retry } = useOnlinePage(search, activeLibraryPath, itemsPerPage, true);
    const [menu, setMenu] = useState<{ listing: OnlineListing; anchor: { x: number; y: number } | null } | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => { scrollRef.current?.scrollTo?.({ top: 0 }); }, [page]);

    const listings = page?.listings ?? [];
    const openIndex = listings.findIndex(({ id }) => id === openId);
    const installable = search.list && actions.canInstall ? listings.filter(listing => isInstallable(listing) && !downloading.has(listing.fileName.toLowerCase())) : [];
    const showMenu = (listing: OnlineListing, anchor: { x: number; y: number } | null) => setMenu({ listing, anchor: isPhone ? null : anchor });

    const content = (() => {
        if (error) {
            return (
                <ScreenNotice Icon={CloudOff} title={isHubDown(error) ? 'The VaM Hub isn’t answering' : 'This did not work'}>
                    <p>{isHubDown(error) ? 'Check your connection, or try again in a while. Your own library works as always.' : describeBackendError(error)}</p>
                    <Button onClick={() => void retry()}>Try again</Button>
                </ScreenNotice>
            );
        }
        if (!page) return <div role="status" aria-label="Asking the VaM Hub" className="h-full grid place-content-center"><Loader2 size={28} className="animate-spin text-accent-text" /></div>;
        if (listings.length === 0) {
            return (
                <ScreenNotice Icon={PackageSearch} title={search.list === 'updates' ? 'Everything is up to date' : search.list === 'missing' ? 'Nothing is missing' : 'Nothing found'}>
                    <p>{search.list ? 'The VaM Hub has nothing else for this library.' : 'Try other words, or fewer of them.'}</p>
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
                        isDownloading={listing.fileName !== '' && downloading.has(listing.fileName.toLowerCase())}
                        actions={actions}
                        onOpen={() => open(listing.id === openId ? null : listing.id)}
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
                counts={counts}
                total={page?.total ?? null}
                isLoading={isLoading && !error}
                bulkAction={installable.length > 1 && (
                    <Button size="sm" className="h-9 shrink-0" onClick={() => actions.install(installable)}><FolderInput size={15} />Install these {installable.length.toLocaleString()}…</Button>
                )}
            />
            <div className="flex-1 flex overflow-hidden relative">
                <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                    <div ref={scrollRef} className="flex-1 overflow-auto custom-scrollbar [mask-image:linear-gradient(#000_calc(100%-28px),transparent)]">{content}</div>
                    {page && !error && page.total > page.perPage && (
                        <div className="relative z-10 shrink-0 px-3 py-1 md:px-6 md:pt-2 md:pb-3.5">
                            <Pagination currentPage={search.page} totalItems={page.total} itemsPerPage={page.perPage} onChange={next => change({ page: next })} />
                        </div>
                    )}
                </div>
                <AnimatePresence>
                    {openId && (
                        <OnlineDetailsPanel
                            id={openId}
                            listing={listings[openIndex]}
                            privacy={privacy}
                            downloading={downloading}
                            actions={actions}
                            onPrevious={openIndex > 0 ? () => open(listings[openIndex - 1].id) : undefined}
                            onNext={openIndex >= 0 && openIndex < listings.length - 1 ? () => open(listings[openIndex + 1].id) : undefined}
                            onClose={() => open(null)}
                            onShowMenu={showMenu}
                        />
                    )}
                </AnimatePresence>
            </div>
            <ActionMenu
                isOpen={menu !== null}
                title={menu ? (privacy.hidePackageNames ? 'Hidden name' : menu.listing.title) : ''}
                groups={menu ? actions.menuFor(menu.listing) : []}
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
