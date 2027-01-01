import { createContext, FC, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useToasts } from '../../context/ToastContext';
import { fetchIsOnline, ONLINE_CHANGED_EVENT, OnlineQuery, setOnline } from '../../services/discover';
import { isHost, onHostEvent } from '../../services/host';
import { VarPackage } from '../../types';
import { FIRST_PAGE } from '../../utils/pagination';
import { describeBackendError } from '../../utils/passwordRules';
import { useAuth } from '../auth/AuthContext';
import { CategoryShortcuts } from '../library/categories';

/** What is looked for. The library and the page size come from elsewhere. */
export type Search = Omit<OnlineQuery, 'library' | 'perPage'>;

const EVERYTHING: Search = { list: '', text: '', creator: '', tag: '', types: [], price: '', sort: 'newest', page: FIRST_PAGE };

interface DiscoverContextType {
    /** Whether YAVAM may contact the VaM Hub. Null until that is known. */
    isOnline: boolean | null;
    /** Resolves to whether it worked. */
    switchOnline: (isOnline: boolean) => Promise<boolean>;
    search: Search;
    /** Anything but a new page starts at the first page again. */
    change: (patch: Partial<Search>) => void;
    openId: string | null;
    open: (id: string | null) => void;
    /** The package whose missing dependencies are looked for. */
    missingFor: VarPackage | null;
    findMissingFor: (pkg: VarPackage | null) => void;
}

const DiscoverContext = createContext<DiscoverContextType | undefined>(undefined);

/** The VaM Hub does not know categories, prices or tags for the two lists made on this computer. */
const merge = (previous: Search, patch: Partial<Search>): Search => {
    const next = { ...previous, page: FIRST_PAGE, ...patch };
    if (patch.list) return { ...next, types: [], tag: '', price: '' };
    return patch.types?.length || patch.tag || patch.price ? { ...next, list: '' } : next;
};

/** What Discover shows, kept while another screen is open. */
export const DiscoverProvider: FC<{ children: ReactNode }> = ({ children }) => {
    const { addToast } = useToasts();
    const { isAuthenticated } = useAuth();
    const [isOnline, setIsOnline] = useState<boolean | null>(null);
    const [search, setSearch] = useState(EVERYTHING);
    const [openId, setOpenId] = useState<string | null>(null);
    const [missingFor, setMissingFor] = useState<VarPackage | null>(null);

    useEffect(() => {
        const stop = onHostEvent<boolean>(ONLINE_CHANGED_EVENT, setIsOnline);
        // Guests may not look online, and asking would end in a sign-in window.
        if (isHost() || isAuthenticated) fetchIsOnline().then(setIsOnline).catch(() => setIsOnline(false));
        else setIsOnline(false);
        return stop;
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

    const value = useMemo<DiscoverContextType>(() => ({
        isOnline, switchOnline, search, openId, open: setOpenId, missingFor, findMissingFor: setMissingFor,
        change: patch => setSearch(previous => merge(previous, patch)),
    }), [isOnline, switchOnline, search, openId, missingFor]);
    return <DiscoverContext.Provider value={value}>{children}</DiscoverContext.Provider>;
};

export const useDiscover = () => {
    const context = useContext(DiscoverContext);
    if (!context) throw new Error('useDiscover must be used within DiscoverProvider');
    return context;
};

/** The same shortcuts as in the library, for what is online. */
export const useOnlineCategories = (): CategoryShortcuts => {
    const { search: { types, list }, change } = useDiscover();
    const isActive = (type: string) => types.includes(type);
    const without = (type: string) => types.filter(other => other !== type);
    return {
        isActive,
        isShowingAll: types.length === 0 && !list,
        showAll: () => change({ types: [], list: '' }),
        pick: (type, e) => {
            if (e.ctrlKey || e.metaKey) return change({ types: isActive(type) ? without(type) : [...types, type] });
            change({ types: isActive(type) && types.length === 1 ? [] : [type] });
        },
    };
};
