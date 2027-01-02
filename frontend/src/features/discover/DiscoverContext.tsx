import { createContext, Dispatch, FC, ReactNode, SetStateAction, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useToasts } from '../../context/ToastContext';
import { fetchIsOnline, ONLINE_CHANGED_EVENT, OnlineListing, OnlineQuery, OnlineSort, setOnline } from '../../services/discover';
import { EVENTS_MISSED, isHost, onHostEvent } from '../../services/host';
import { VarPackage } from '../../types';
import { FIRST_PAGE } from '../../utils/pagination';
import { describeBackendError } from '../../utils/passwordRules';
import { useAuth } from '../auth/AuthContext';
import { categoryShortcuts, CategoryShortcuts } from '../library/categories';
import { fitToHub, readOnlineFilters, termsOf } from './onlineQuery';

/** What is looked for. The library and the page size come from elsewhere. */
export type Search = Omit<OnlineQuery, 'library' | 'perPage'>;

/** Every query goes to the VaM Hub, so words wait until the typing pauses. Terms count at once. */
const TYPING_PAUSE_MS = 500;

const useSettledQuery = (query: string) => {
    const [settled, setSettled] = useState(query);
    const isOnlyTyping = query !== settled && termsOf(query) === termsOf(settled);
    useEffect(() => {
        if (!isOnlyTyping) return setSettled(query);
        const timer = setTimeout(() => setSettled(query), TYPING_PAUSE_MS);
        return () => clearTimeout(timer);
    }, [query, isOnlyTyping]);
    return settled;
};

interface DiscoverContextType {
    /** Whether YAVAM may contact the VaM Hub. Null until that is known. */
    isOnline: boolean | null;
    /** Resolves to whether it worked. */
    switchOnline: (isOnline: boolean) => Promise<boolean>;
    /** What the search bar says, in the same words as in the library. */
    query: string;
    setQuery: (query: string) => void;
    /** The query as it is asked for. */
    search: Search;
    setSort: (sort: OnlineSort) => void;
    goToPage: (page: number) => void;
    openId: string | null;
    setOpenId: (id: string | null) => void;
    selectedIds: ReadonlySet<string>;
    setSelectedIds: Dispatch<SetStateAction<Set<string>>>;
    /** Opens one package and ends the selection. Null closes it. */
    open: (id: string | null) => void;
    /** Everything shown so far, because a selection can reach over several pages. */
    seen: Map<string, OnlineListing>;
    /** The package whose missing dependencies are looked for. */
    missingFor: VarPackage | null;
    findMissingFor: (pkg: VarPackage | null) => void;
}

const DiscoverContext = createContext<DiscoverContextType | undefined>(undefined);

/** What Discover shows, kept while another screen is open. */
export const DiscoverProvider: FC<{ children: ReactNode }> = ({ children }) => {
    const { addToast } = useToasts();
    const { isAuthenticated } = useAuth();
    const [isOnline, setIsOnline] = useState<boolean | null>(null);
    const [query, setWrittenQuery] = useState('');
    const [sort, setSort] = useState<OnlineSort>('newest');
    const [place, setPlace] = useState({ of: '', page: FIRST_PAGE });
    const settledQuery = useSettledQuery(query);
    // Anything else to look at starts at the first page again.
    const shown = `${sort} ${settledQuery}`;
    const page = place.of === shown ? place.page : FIRST_PAGE;
    const search = useMemo<Search>(() => ({ ...readOnlineFilters(settledQuery), sort, page }), [settledQuery, sort, page]);
    const setQuery = useCallback((next: string) => setWrittenQuery(fitToHub(next)), []);
    const goToPage = useCallback((next: number) => setPlace({ of: shown, page: next }), [shown]);
    const [openId, setOpenId] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [seen] = useState(() => new Map<string, OnlineListing>());
    const [missingFor, setMissingFor] = useState<VarPackage | null>(null);

    useEffect(() => {
        // Guests may not look online, and asking would end in a sign-in window.
        if (!isHost() && !isAuthenticated) return setIsOnline(false);
        const load = () => { fetchIsOnline().then(setIsOnline).catch(() => setIsOnline(false)); };
        load();
        const stops = [onHostEvent<boolean>(ONLINE_CHANGED_EVENT, setIsOnline), onHostEvent(EVENTS_MISSED, load)];
        return () => stops.forEach(stop => stop());
    }, [isAuthenticated]);

    const switchOnline = useCallback(async (next: boolean) => {
        try {
            await setOnline(next);
            setIsOnline(next);
            return true;
        } catch (error) {
            addToast(describeBackendError(error), 'error');
            return false;
        }
    }, [addToast]);

    const open = useCallback((id: string | null) => {
        setOpenId(id);
        setSelectedIds(new Set(id === null ? [] : [id]));
    }, []);

    const value = useMemo<DiscoverContextType>(() => ({
        isOnline, switchOnline, query, setQuery, search, setSort, goToPage, openId, setOpenId, selectedIds, setSelectedIds, open, seen, missingFor, findMissingFor: setMissingFor,
    }), [isOnline, switchOnline, query, setQuery, search, goToPage, openId, selectedIds, open, seen, missingFor]);
    return <DiscoverContext.Provider value={value}>{children}</DiscoverContext.Provider>;
};

export const useDiscover = () => {
    const context = useContext(DiscoverContext);
    if (!context) throw new Error('useDiscover must be used within DiscoverProvider');
    return context;
};

/** The same shortcuts as in the library, for what is online. */
export const useOnlineCategories = (): CategoryShortcuts => {
    const { query, setQuery } = useDiscover();
    return categoryShortcuts(query, setQuery);
};
