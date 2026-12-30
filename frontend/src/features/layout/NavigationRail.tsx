import { useRef, useState } from 'react';
import clsx from 'clsx';
import { Box, Clapperboard, Compass, LayoutGrid, Library, LucideIcon, PersonStanding, Plug, PocketKnife, Settings, Shirt, Sparkles, UserRound, Users, Waves } from 'lucide-react';
import { AnchoredMenu } from '../../components/ui/AnchoredMenu';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { addToken, clearField, hasToken } from '../../utils/search';
import { libraryName } from '../../utils/libraryName';
import { LibraryList } from '../library/LibraryList';

const MENU_GAP_PX = 12;

/** `type` is the value the scanner assigns to a package. */
const CATEGORIES: { type: string; label: string; Icon: LucideIcon }[] = [
    { type: 'Look', label: 'Looks', Icon: UserRound },
    { type: 'Scene', label: 'Scenes', Icon: Clapperboard },
    { type: 'Clothing', label: 'Clothing', Icon: Shirt },
    { type: 'Hair', label: 'Hair', Icon: Waves },
    { type: 'Pose', label: 'Poses', Icon: PersonStanding },
    { type: 'Asset', label: 'Assets', Icon: Box },
    { type: 'Plugin', label: 'Plugins', Icon: Plug },
];

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400';
const iconButton = `w-11 h-11 shrink-0 grid place-items-center rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 transition-colors ${focusRing}`;

/** A planned screen. Stays focusable, so its tooltip and label also reach keyboard and screen reader users. */
const ComingSoonButton = ({ label, Icon }: { label: string; Icon: LucideIcon }) => (
    <button
        aria-disabled="true"
        aria-label={`${label}, coming soon`}
        title={`${label}: coming soon`}
        className={`w-11 h-11 shrink-0 grid place-items-center rounded-lg text-gray-600 cursor-not-allowed ${focusRing}`}
    >
        <Icon size={21} />
    </button>
);

/** The package grid is the only screen so far, so this always marks the current one and shows every category again. */
const LibraryScreenButton = () => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    return (
        <button
            onClick={() => setSearchQuery(clearField(searchQuery, 'type'))}
            aria-current="page"
            aria-label="Library"
            title="Library"
            className={`w-11 h-11 shrink-0 grid place-items-center rounded-lg text-blue-400 bg-blue-600/20 ${focusRing}`}
        >
            <LayoutGrid size={21} />
        </button>
    );
};

const RailDivider = () => <hr className="w-7 my-1 shrink-0 border-gray-700" />;

const LibrarySwitcher = () => {
    const { libraries, activeLibIndex } = useLibraryContext();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
    const activePath = libraries[activeLibIndex];
    const name = activePath ? libraryName(activePath) : 'No library';

    const toggle = () => {
        const box = triggerRef.current?.getBoundingClientRect();
        setAnchor(anchor || !box ? null : { x: box.right + MENU_GAP_PX, y: box.top });
    };

    return (
        <div className="w-full flex flex-col items-center gap-0.5">
            <button
                ref={triggerRef}
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={anchor !== null}
                aria-label={`Libraries, now ${name}`}
                title={activePath ?? name}
                className={clsx(iconButton, 'bg-gray-700/50')}
            >
                <Library size={21} />
            </button>
            <span aria-hidden="true" className="w-full px-1 text-center text-[11px] leading-[14px] text-gray-400 truncate">{name}</span>
            {anchor && (
                <AnchoredMenu anchor={anchor} onClose={() => setAnchor(null)} triggerRef={triggerRef} role="dialog" ariaLabel="Libraries" className="w-72">
                    <LibraryList onDone={() => setAnchor(null)} />
                </AnchoredMenu>
            )}
        </div>
    );
};

/**
 * Browses one category at a time: picking one replaces the previous, picking it
 * again shows everything. In windows too low for seven labels, the labels become
 * tooltips.
 */
const CategoryShortcuts = () => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    const queryWithoutCategory = clearField(searchQuery, 'type');

    return (
        <div role="group" aria-label="Categories" className="flex-1 min-h-0 w-full flex flex-col items-center gap-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CATEGORIES.map(({ type, label, Icon }) => {
                const isActive = hasToken(searchQuery, 'type', type);
                return (
                    <button
                        key={type}
                        aria-pressed={isActive}
                        aria-label={label}
                        title={label}
                        onClick={() => setSearchQuery(isActive ? queryWithoutCategory : addToken(queryWithoutCategory, 'type', type))}
                        className={clsx(
                            'w-[54px] h-12 [@media(max-height:839px)]:h-9 shrink-0 flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] leading-[14px] transition-colors focus-visible:ring-inset',
                            focusRing,
                            isActive ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-700',
                        )}
                    >
                        <Icon size={19} />
                        <span className="[@media(max-height:839px)]:hidden">{label}</span>
                    </button>
                );
            })}
        </div>
    );
};

/**
 * Main navigation on desktop widths. Stacked above the filter panel, which
 * slides out from behind it.
 */
export const NavigationRail = ({ onOpenSettings }: { onOpenSettings: () => void }) => (
    <nav aria-label="Main" className="hidden md:flex relative z-50 w-[60px] shrink-0 flex-col items-center gap-1.5 py-3 bg-gray-800 border-t border-r border-gray-700">
        <LibrarySwitcher />
        <RailDivider />
        <LibraryScreenButton />
        <ComingSoonButton label="Creators" Icon={Users} />
        <ComingSoonButton label="Discover" Icon={Compass} />
        <ComingSoonButton label="Cleanup" Icon={Sparkles} />
        <RailDivider />
        <CategoryShortcuts />
        <ComingSoonButton label="Pocket" Icon={PocketKnife} />
        <button onClick={onOpenSettings} aria-label="Settings" title="Settings" className={iconButton}>
            <Settings size={21} />
        </button>
    </nav>
);
