import { useRef } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { Compass, LayoutGrid, LucideIcon, PanelLeftClose, PanelLeftOpen, PocketKnife, Settings, Sparkles, Users } from 'lucide-react';
import { useKeybind, useKeybindSubscription } from '../../context/KeybindContext';
import { useScreenContext } from '../../context/ScreenContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useMenuNames } from '../../hooks/useMenuNames';
import { countOf } from '../../utils/countOf';
import { useAuth } from '../auth/AuthContext';
import { CATEGORIES, useCategoryShortcuts } from '../library/categories';
import { useOnlineCategories } from '../discover/DiscoverContext';
import { usePocket } from '../pocket/PocketContext';
import { LibrarySwitcher } from './LibrarySwitcher';
import { useNameBubble } from './useNameBubble';

const SWIPE_PX = 24;
const MOST_SHOWN = 999;

const BUBBLE_SPRING = { type: 'spring', stiffness: 420, damping: 32 } as const;

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-content';
/** The side padding centres the icon in the folded rail, so icons keep their place when it unfolds. */
const rowShape = 'md:w-full md:flex-none md:flex-row md:justify-start md:gap-3.5 md:px-[12.5px] md:text-[15px] font-display font-medium shrink-0 flex items-center rounded-xl';
/** Only the size springs: fading a colour here makes the buttons flicker under a moving pointer. */
const hoverGrowth = 'transition-transform duration-200 ease-spring';

/** Marks the open screen, and slides to the next one. */
const CurrentBubble = () => (
    <motion.span
        layoutId="rail-bubble"
        transition={BUBBLE_SPRING}
        className="absolute -z-10 inset-0 max-md:inset-y-1 rounded-xl bg-gloss shadow-[inset_0_1.5px_0_rgb(255_255_255_/_.5),0_6px_18px_color-mix(in_srgb,var(--accent)_35%,transparent)]"
    />
);

interface NavButtonProps {
    label: string;
    Icon: LucideIcon;
    hasName: boolean;
    onClick?: () => void;
    isCurrent?: boolean;
    /** A planned screen. Stays focusable, so its tooltip and label also reach keyboard and screen reader users. */
    isComingSoon?: boolean;
    /** New enough that something may still go wrong. */
    isBeta?: boolean;
    /** How many packages wait behind the button. */
    count?: number;
}

const NavButton = ({ label, Icon, hasName, onClick, isCurrent = false, isComingSoon = false, isBeta = false, count = 0 }: NavButtonProps) => (
    <button
        onClick={onClick}
        aria-current={isCurrent ? 'page' : undefined}
        aria-disabled={isComingSoon || undefined}
        aria-label={isComingSoon ? `${label}, coming soon` : count > 0 ? `${label}, ${countOf(count, 'package')}` : label}
        data-name={isComingSoon ? `${label}: coming soon` : isBeta ? `${label} (beta)` : label}
        title={isComingSoon && hasName ? `${label}: coming soon` : undefined}
        className={clsx(
            rowShape, focusRing, hoverGrowth,
            'relative z-0 flex-1 min-w-0 h-full flex-col justify-center gap-0.5 md:h-[46px] md:[@media(max-height:839px)]:h-[38px]',
            isComingSoon ? 'text-muted cursor-not-allowed'
                : isCurrent ? 'text-accent-ink'
                : clsx('text-soft hover:text-content', hasName ? 'playful:hover:scale-[1.03]' : 'playful:hover:scale-[1.14]'),
        )}
    >
        {isCurrent && <CurrentBubble />}
        <span className="relative shrink-0">
            <Icon size={21} />
            {count > 0 && <span key={count} className="absolute -top-2 left-3 min-w-[18px] h-[18px] px-1 grid place-items-center rounded-full bg-accent text-accent-ink text-[11px] leading-none font-bold tabular-nums playful:animate-pop">{count > MOST_SHOWN ? `${MOST_SHOWN}+` : count}</span>}
        </span>
        {hasName && <span className="max-w-full truncate max-md:text-[10.5px] max-md:leading-[14px]">{label}</span>}
        {hasName && isBeta && <span className="max-md:hidden ml-auto px-1.5 rounded-md bg-content/10 font-sans text-[11px] leading-[18px] font-bold">Beta</span>}
    </button>
);

const RailDivider = () => <hr className="mx-3 my-0.5 shrink-0 self-stretch border-content/10" />;

const CategoryShortcuts = ({ hasNames }: { hasNames: boolean }) => {
    const { screen, setScreen } = useScreenContext();
    const local = useCategoryShortcuts();
    const online = useOnlineCategories();
    const isDiscovering = screen === 'discover';
    const { isActive, pick } = isDiscovering ? online : local;
    const isShown = (type: string) => (screen === 'library' || isDiscovering) && isActive(type);
    const open = (type: string, e: React.MouseEvent) => {
        // Pressing the category that is already filtered would clear it, so coming back only shows it.
        if (screen === 'library' || isDiscovering || !isActive(type)) pick(type, e);
        if (!isDiscovering) setScreen('library');
    };
    return (
        <div role="group" aria-label="Categories" className="flex-1 min-h-0 w-full flex flex-col gap-0.5 overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CATEGORIES.map(({ type, label, Icon }) => (
                <button
                    key={type}
                    aria-pressed={isShown(type)}
                    aria-label={label}
                    data-name={label}
                    onClick={e => open(type, e)}
                    className={clsx(
                        rowShape, focusRing, 'h-10 [@media(max-height:839px)]:h-[34px]',
                        isShown(type) ? 'bg-content text-inverse font-semibold' : 'text-soft hover:text-content hover:bg-content/10',
                    )}
                >
                    <Icon size={19} className="shrink-0 mx-px" />
                    {hasNames && <span className="truncate">{label}</span>}
                </button>
            ))}
        </div>
    );
};

/** Swiping the phone bar up shows the names, swiping it down hides them. */
const useNamesSwipe = (setHasNames: (next: boolean) => void) => {
    const startY = useRef<number | null>(null);
    return {
        onTouchStart: (e: React.TouchEvent) => { startY.current = e.touches[0].clientY; },
        onTouchEnd: (e: React.TouchEvent) => {
            const movedDown = startY.current === null ? 0 : e.changedTouches[0].clientY - startY.current;
            startY.current = null;
            if (Math.abs(movedDown) > SWIPE_PX) setHasNames(movedDown < 0);
        },
    };
};

/**
 * Main navigation: a rail on the left on desktop widths, a bar at the bottom on
 * phones, where the toolbar holds the libraries and categories. Folded it shows
 * only icons, unfolded their names too. Library returns to the package grid, and
 * shows every category again when the grid is already open.
 */
export const NavigationRail = () => {
    const isPhone = useIsPhone();
    // @ts-ignore
    const isDesktopApp = Boolean(window.go);
    const { screen, setScreen } = useScreenContext();
    const { showAll } = useCategoryShortcuts();
    const { showAll: showAllOnline } = useOnlineCategories();
    const { pocketCount, openPocket } = usePocket();
    // A guest may do nothing that these are for.
    const { isGuest } = useAuth();
    const { hasNames, setHasNames } = useMenuNames();
    const { definitions } = useKeybind();
    const { handlers, nameBubble } = useNameBubble(!isPhone && !hasNames);
    const swipe = useNamesSwipe(setHasNames);

    const toggleNames = () => setHasNames(!hasNames);
    useKeybindSubscription('toggle_menu_names', toggleNames, [hasNames, setHasNames]);
    const shortcut = definitions.find(d => d.id === 'toggle_menu_names')?.defaultKeys.join('+');
    const toggleLabel = hasNames ? 'Fold the menu' : 'Unfold the menu';
    const ToggleIcon = hasNames ? PanelLeftClose : PanelLeftOpen;

    return (
        <nav
            aria-label="Main"
            {...handlers}
            {...(isPhone ? swipe : undefined)}
            className={clsx(
                'relative z-20 shrink-0 flex items-center rounded-3xl bg-surface/90 shadow-panel',
                'max-md:mx-2.5 max-md:mt-1.5 max-md:mb-[calc(10px+env(safe-area-inset-bottom))] max-md:px-1.5 max-md:touch-none max-md:transition-[height]',
                'md:flex-col md:gap-1 md:ml-3 md:mb-3 md:px-[9px] md:py-2.5 md:transition-[width] duration-200',
                // The desktop title bar already leaves room above.
                isDesktopApp ? 'md:mt-0.5' : 'md:mt-3',
                hasNames ? 'max-md:h-[66px] md:w-[204px]' : 'max-md:h-14 md:w-16',
            )}
        >
            {isPhone ? (
                <button onClick={toggleNames} aria-label={toggleLabel} aria-expanded={hasNames} className="absolute z-10 -top-3 left-1/2 -translate-x-1/2 w-24 h-6 grid place-items-center">
                    <span className="w-[38px] h-[5px] rounded-full bg-line-strong shadow" />
                </button>
            ) : <><LibrarySwitcher isInRail hasName={hasNames} /><RailDivider /></>}
            <NavButton label="Library" Icon={LayoutGrid} hasName={hasNames} onClick={screen === 'library' ? showAll : () => setScreen('library')} isCurrent={screen === 'library'} />
            <NavButton label="Creators" Icon={Users} hasName={hasNames} isComingSoon />
            {!isGuest && <NavButton label="Discover" Icon={Compass} hasName={hasNames} isBeta onClick={screen === 'discover' ? showAllOnline : () => setScreen('discover')} isCurrent={screen === 'discover'} />}
            {!isGuest && <NavButton label="Cleanup" Icon={Sparkles} hasName={hasNames} onClick={() => setScreen('cleanup')} isCurrent={screen === 'cleanup'} />}
            {!isPhone && <><RailDivider /><CategoryShortcuts hasNames={hasNames} /></>}
            {!isGuest && <NavButton label="Pocket" Icon={PocketKnife} hasName={hasNames} count={pocketCount} onClick={() => openPocket()} />}
            <NavButton label="Settings" Icon={Settings} hasName={hasNames} onClick={() => setScreen('settings')} isCurrent={screen === 'settings'} />
            {!isPhone && (
                <button
                    onClick={toggleNames}
                    aria-label={toggleLabel}
                    aria-expanded={hasNames}
                    data-name={`Show names${shortcut ? ` (${shortcut})` : ''}`}
                    title={hasNames && shortcut ? `Shortcut: ${shortcut}` : undefined}
                    className={clsx(rowShape, focusRing, 'h-[46px] [@media(max-height:839px)]:h-[38px] text-muted hover:text-content')}
                >
                    <ToggleIcon size={21} className="shrink-0" />
                    {hasNames && <span>Fold</span>}
                </button>
            )}
            {nameBubble}
        </nav>
    );
};
