import { ReactNode } from 'react';
import clsx from 'clsx';
import { ArrowDownWideNarrow, ArrowUpAZ, ArrowUpCircle, ArrowUpDown, Calendar, Check, Flame, Gift, Hourglass, LucideIcon, Star, Tag, TrendingUp, Unplug, Wallet } from 'lucide-react';
import { Choice, ChoiceMenu } from '../../../components/ui/ChoiceMenu';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { OnlineCounts, OnlineList, OnlineSort, Price } from '../../../services/discover';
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

const PRICES: Choice<Price | ''>[] = [
    { id: '', label: 'Any price', Icon: Check },
    { id: 'free', label: 'Free', Icon: Gift },
    { id: 'paid', label: 'Paid', Icon: Wallet },
    { id: 'early-access', label: 'Early access', Icon: Hourglass },
];

interface ListPillProps {
    list: Exclude<OnlineList, ''>;
    count: number;
    Icon: LucideIcon;
    label: string;
    title: string;
    tone: string;
    activeTone: string;
}

const ListPill = ({ list, count, Icon, label, title, tone, activeTone }: ListPillProps) => {
    const { search, change } = useDiscover();
    const isOn = search.list === list;
    if (count === 0 && !isOn) return null;
    return (
        <button
            onClick={() => change({ list: isOn ? '' : list })}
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
    counts: OnlineCounts | null;
    total: number | null;
    isLoading: boolean;
    /** Acts on everything that is shown. */
    bulkAction: ReactNode;
}

/** Search, lists and order of what is online. */
export const DiscoverToolbar = ({ view, counts, total, isLoading, bulkAction }: DiscoverToolbarProps) => {
    const isPhone = useIsPhone();
    const { search, change } = useDiscover();
    const categories = useOnlineCategories();

    const pills = counts && (
        <>
            <ListPill list="missing" count={counts.missing} Icon={Unplug} label="missing here" title="Packages this library needs that none of your libraries have" tone="bg-warning/15 text-warning hover:bg-warning/25" activeTone="bg-warning text-status-ink" />
            <ListPill list="updates" count={counts.updates} Icon={ArrowUpCircle} label={counts.updates === 1 ? 'update' : 'updates'} title="Newer versions of packages in this library" tone="bg-accent/15 text-accent-text hover:bg-accent/25" activeTone="bg-accent text-accent-ink" />
        </>
    );
    // The two lists are made on this computer and have an order of their own.
    const choices = !search.list && (
        <>
            <ChoiceMenu title="Price" Icon={Tag} choices={PRICES} value={search.price} onChange={price => change({ price })} />
            <ChoiceMenu title="Sort" Icon={ArrowUpDown} choices={SORTS} value={search.sort} onChange={sort => change({ sort })} />
        </>
    );

    return (
        <header className="relative z-30 shrink-0">
            <div className="flex items-center gap-2 md:gap-3 px-3 md:px-6 py-2.5">
                {isPhone && <LibrarySwitcher />}
                <OnlineSearchBar total={total} isLoading={isLoading} />
                {!isPhone && <div className="ml-auto shrink-0 flex items-center gap-2">{choices}<ViewControls {...view} /></div>}
            </div>
            {isPhone ? (
                <div className="flex items-center gap-1.5 px-3 pb-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {bulkAction}{pills}{choices}<CategoryRow {...categories} /><ViewControls {...view} />
                </div>
            ) : (counts && (counts.missing > 0 || counts.updates > 0 || search.list) || bulkAction) && (
                <div className="flex items-center gap-2 px-6 pb-2">{pills}{bulkAction}</div>
            )}
        </header>
    );
};
