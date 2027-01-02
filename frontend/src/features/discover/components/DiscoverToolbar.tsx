import { ReactNode } from 'react';
import clsx from 'clsx';
import { ArrowDownWideNarrow, ArrowUpAZ, ArrowUpCircle, ArrowUpDown, Calendar, Flame, LucideIcon, Star, TrendingUp, Unplug } from 'lucide-react';
import { Choice, ChoiceMenu } from '../../../components/ui/ChoiceMenu';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { OnlineCounts, OnlineListing, OnlineSort } from '../../../services/discover';
import { addToken, clearField, hasToken } from '../../../utils/search';
import { CategoryRow } from '../../layout/CategoryRow';
import { LibrarySwitcher } from '../../layout/LibrarySwitcher';
import { ViewControls, ViewSettings } from '../../layout/ViewControls';
import { useDiscover, useOnlineCategories } from '../DiscoverContext';
import { OnlineSearchBar } from './OnlineSearchBar';

const SORTS: Choice<OnlineSort>[] = [
    { id: 'newest', label: 'Newest first', Icon: Calendar },
    { id: 'hot', label: 'Hot picks', Icon: Flame },
    { id: 'trending', label: 'Trending', Icon: TrendingUp },
    { id: 'downloads', label: 'Most downloads', Icon: ArrowDownWideNarrow },
    { id: 'rating', label: 'Best rated', Icon: Star },
    { id: 'name', label: 'Name, A to Z', Icon: ArrowUpAZ },
];

/** For the two lists, which are made on this computer. */
const LIST_SORTS: Choice<OnlineSort>[] = [
    { id: 'newest', label: 'Most needed first', Icon: Unplug },
    { id: 'name', label: 'Name, A to Z', Icon: ArrowUpAZ },
];

interface ListPillProps {
    /** The value of its `status:` term. */
    status: string;
    count: number;
    Icon: LucideIcon;
    label: string;
    title: string;
    tone: string;
    activeTone: string;
}

const ListPill = ({ status, count, Icon, label, title, tone, activeTone }: ListPillProps) => {
    const { query, setQuery } = useDiscover();
    const isOn = hasToken(query, 'status', status);
    // Statuses add up, so the other one would dilute the result.
    const others = clearField(query, 'status');
    if (count === 0 && !isOn) return null;
    return (
        <button
            onClick={() => setQuery(isOn ? others : addToken(others, 'status', status))}
            aria-pressed={isOn}
            title={title}
            className={clsx('h-9 px-3.5 shrink-0 inline-flex items-center gap-1.5 rounded-xl text-sm font-bold whitespace-nowrap transition-colors', isOn ? activeTone : tone)}
        >
            <Icon size={15} /><span className="tabular-nums">{count.toLocaleString()}</span> {label}
        </button>
    );
};

interface DiscoverToolbarProps {
    view: ViewSettings;
    listings: OnlineListing[];
    counts: OnlineCounts | null;
    total: number | null;
    isLoading: boolean;
    /** Acts on everything that is shown. */
    bulkAction: ReactNode;
}

/** Search, lists and order of what is online. */
export const DiscoverToolbar = ({ view, listings, counts, total, isLoading, bulkAction }: DiscoverToolbarProps) => {
    const isPhone = useIsPhone();
    const { search, setSort } = useDiscover();
    const isList = search.lists.length > 0;
    const categories = useOnlineCategories();

    const pills = counts && (
        <>
            <ListPill status="needed" count={counts.missing} Icon={Unplug} label="missing here" title="Packages this library needs that none of your libraries have" tone="bg-warning/15 text-warning hover:bg-warning/25" activeTone="bg-warning text-status-ink" />
            <ListPill status="update" count={counts.updates} Icon={ArrowUpCircle} label={counts.updates === 1 ? 'update' : 'updates'} title="Newer versions of packages in this library" tone="bg-accent/15 text-accent-text hover:bg-accent/25" activeTone="bg-accent text-accent-ink" />
        </>
    );
    const sortMenu = <ChoiceMenu title="Sort" Icon={ArrowUpDown} choices={isList ? LIST_SORTS : SORTS} value={isList && search.sort !== 'name' ? 'newest' : search.sort} onChange={setSort} />;

    return (
        <header className="relative z-30 shrink-0">
            <div className="flex items-center gap-2 md:gap-3 px-3 md:px-6 py-2.5">
                {isPhone && <LibrarySwitcher />}
                <OnlineSearchBar listings={listings} counts={counts} total={total} isLoading={isLoading} />
                {!isPhone && <div className="ml-auto shrink-0 flex items-center gap-2">{sortMenu}<ViewControls {...view} /></div>}
            </div>
            {isPhone ? (
                <div className="flex items-center gap-1.5 px-3 pb-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {bulkAction}{pills}{sortMenu}<CategoryRow {...categories} /><ViewControls {...view} />
                </div>
            ) : (counts && (counts.missing > 0 || counts.updates > 0 || isList) || bulkAction) && (
                <div className="flex items-center gap-2 px-6 pb-2">{pills}{bulkAction}</div>
            )}
        </header>
    );
};
