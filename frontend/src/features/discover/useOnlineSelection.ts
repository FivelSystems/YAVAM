import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useScreenKeybind } from '../../context/ScreenContext';
import { useListKeybinds } from '../../hooks/useListKeybinds';
import { useListSelection } from '../../hooks/useListSelection';
import { OnlineListing } from '../../services/discover';
import { FIRST_PAGE } from '../../utils/pagination';
import { useDiscover } from './DiscoverContext';
import { ListingActions } from './useListingActions';

interface Paging {
    /** The page that was asked for last. */
    page: number;
    lastPage: number;
    /** The listings still belong to another page. */
    isLoading: boolean;
}

/** Opening, picking and the keys of the library, for a list of which only one page is known at a time. */
export const useOnlineSelection = (listings: OnlineListing[], { page, lastPage, isLoading }: Paging, actions: ListingActions) => {
    const { openId, setOpenId, selectedIds, setSelectedIds, open, seen, goToPage: showPage } = useDiscover();
    const ids = useMemo(() => {
        listings.forEach(listing => seen.set(listing.id, listing));
        return listings.map(({ id }) => id);
    }, [listings, seen]);
    const { isSelecting, moveTo, click, toggle, step } = useListSelection({ ids, openId, setOpenId, selectedIds, setSelectedIds });
    const isOpenHere = openId !== null && ids.includes(openId);

    /** Set while walking onto another page, until that page is here. */
    const arriving = useRef<{ page: number; direction: -1 | 1; adds: boolean } | null>(null);
    const goToPage = useCallback((next: number) => { arriving.current = null; showPage(next); }, [showPage]);

    const navigate = useCallback((direction: -1 | 1, adds: boolean) => {
        if (openId === null || ids.length === 0 || isLoading) return;
        if (!isOpenHere) return moveTo(ids[direction === 1 ? 0 : ids.length - 1], adds);
        const next = page + direction;
        if (step(direction, adds) !== null || next < FIRST_PAGE || next > lastPage) return;
        arriving.current = { page: next, direction, adds };
        showPage(next);
    }, [openId, ids, isOpenHere, isLoading, page, lastPage, moveTo, step, showPage]);

    useEffect(() => {
        const walk = arriving.current;
        if (isLoading || !walk) return;
        arriving.current = null;
        if (walk.page === page && ids.length > 0) moveTo(ids[walk.direction === 1 ? 0 : ids.length - 1], walk.adds);
    }, [isLoading, page, ids, moveTo]);

    const clearSelection = useCallback(() => open(null), [open]);
    const selectPage = useCallback(() => setSelectedIds(new Set(ids)), [setSelectedIds, ids]);
    useListKeybinds('discover', { navigate, selectPage, clearSelection, hasSelection: selectedIds.size > 0 || openId !== null, page, lastPage, goToPage });

    const selected = useMemo(() => [...selectedIds].flatMap(id => seen.get(id) ?? []), [selectedIds, seen, listings]); // eslint-disable-line react-hooks/exhaustive-deps
    const useTargets = (key: string, isFitting: (listing: OnlineListing) => boolean, run: (targets: OnlineListing[]) => void) =>
        useScreenKeybind('discover', key, event => {
            const targets = selected.filter(isFitting);
            if (targets.length === 0) return;
            event.preventDefault();
            run(targets);
        }, [selected, actions]);
    useTargets('pocket_add', listing => actions.canPocket(listing) && !actions.isPocketed(listing), actions.addToPocket);
    useTargets('pocket_remove', actions.isPocketed, actions.dropFromPocket);
    useTargets('install_selected', actions.canInstallThis, actions.install);

    const canStep = (direction: -1 | 1) => isOpenHere && ((direction === 1 ? ids[ids.length - 1] : ids[0]) !== openId || (direction === 1 ? page < lastPage : page > FIRST_PAGE));
    return { openId, selectedIds, selected, isSelecting, click, toggle, navigate, canStep, goToPage, clearSelection, selectPage };
};
