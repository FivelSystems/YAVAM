import { useRef } from 'react';
import clsx from 'clsx';
import { Compass, LayoutGrid, LucideIcon, PanelLeftClose, PanelLeftOpen, PocketKnife, Settings, Sparkles, Users } from 'lucide-react';
import { useKeybind, useKeybindSubscription } from '../../context/KeybindContext';
import { useScreenContext } from '../../context/ScreenContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useMenuNames } from '../../hooks/useMenuNames';
import { CATEGORIES, useCategoryShortcuts } from '../library/categories';
import { LibrarySwitcher } from './LibrarySwitcher';
import { useNameBubble } from './useNameBubble';

const SWIPE_PX = 24;

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400';
/** The side padding centres the icon in the folded rail, so icons keep their place when it unfolds. */
const rowShape = 'md:w-full md:flex-none md:flex-row md:justify-start md:gap-3.5 md:px-[13px] md:text-sm md:font-medium shrink-0 flex items-center rounded-lg';

interface NavButtonProps {
    label: string;
    Icon: LucideIcon;
    hasName: boolean;
    onClick?: () => void;
    isCurrent?: boolean;
    /** A planned screen. Stays focusable, so its tooltip and label also reach keyboard and screen reader users. */
    isComingSoon?: boolean;
}

const NavButton = ({ label, Icon, hasName, onClick, isCurrent = false, isComingSoon = false }: NavButtonProps) => (
    <button
        onClick={onClick}
        aria-current={isCurrent ? 'page' : undefined}
        aria-disabled={isComingSoon || undefined}
        aria-label={isComingSoon ? `${label}, coming soon` : label}
        data-name={isComingSoon ? `${label}: coming soon` : label}
        title={isComingSoon && hasName ? `${label}: coming soon` : undefined}
        className={clsx(
            rowShape, focusRing,
            'flex-1 min-w-0 flex-col justify-center gap-0.5 md:h-11 md:[@media(max-height:839px)]:h-[38px]',
            hasName ? 'h-14' : 'h-12',
            isComingSoon ? 'text-gray-600 cursor-not-allowed'
                : isCurrent ? 'text-blue-400 md:bg-blue-600/20'
                : 'text-gray-400 hover:text-white hover:bg-gray-700',
        )}
    >
        <Icon size={21} className="shrink-0" />
        {hasName && <span className="max-w-full truncate max-md:text-[11px] max-md:leading-[14px]">{label}</span>}
    </button>
);

const RailDivider = () => <hr className="mx-2 my-1 shrink-0 self-stretch border-gray-700" />;

const CategoryShortcuts = ({ hasNames }: { hasNames: boolean }) => {
    const { isActive, pick } = useCategoryShortcuts();
    const { screen, setScreen } = useScreenContext();
    const isShown = (type: string) => screen === 'library' && isActive(type);
    const open = (type: string, e: React.MouseEvent) => {
        // Pressing the category that is already filtered would clear it, so coming back only shows it.
        if (screen === 'library' || !isActive(type)) pick(type, e);
        setScreen('library');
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
                        isShown(type) ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-700',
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
export const NavigationRail = ({ onOpenSettings }: { onOpenSettings: () => void }) => {
    const isPhone = useIsPhone();
    const { screen, setScreen } = useScreenContext();
    const { showAll } = useCategoryShortcuts();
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
                'relative shrink-0 flex items-center bg-gray-800 border-t border-gray-700 px-1 pb-[env(safe-area-inset-bottom)] max-md:touch-none',
                'md:flex-col md:gap-1.5 md:px-2 md:py-3 md:border-r md:transition-[width] md:duration-200 motion-reduce:transition-none',
                hasNames ? 'md:w-[204px]' : 'md:w-16',
            )}
        >
            {isPhone ? (
                <button onClick={toggleNames} aria-label={toggleLabel} aria-expanded={hasNames} className="absolute z-10 -top-3 left-1/2 -translate-x-1/2 w-24 h-6 grid place-items-center">
                    <span className="w-9 h-[5px] rounded-full bg-gray-500 shadow" />
                </button>
            ) : <><LibrarySwitcher isInRail hasName={hasNames} /><RailDivider /></>}
            <NavButton label="Library" Icon={LayoutGrid} hasName={hasNames} onClick={screen === 'library' ? showAll : () => setScreen('library')} isCurrent={screen === 'library'} />
            <NavButton label="Creators" Icon={Users} hasName={hasNames} isComingSoon />
            <NavButton label="Discover" Icon={Compass} hasName={hasNames} isComingSoon />
            <NavButton label="Cleanup" Icon={Sparkles} hasName={hasNames} onClick={() => setScreen('cleanup')} isCurrent={screen === 'cleanup'} />
            {!isPhone && <><RailDivider /><CategoryShortcuts hasNames={hasNames} /></>}
            <NavButton label="Pocket" Icon={PocketKnife} hasName={hasNames} isComingSoon />
            <NavButton label="Settings" Icon={Settings} hasName={hasNames} onClick={onOpenSettings} />
            {!isPhone && (
                <button
                    onClick={toggleNames}
                    aria-label={toggleLabel}
                    aria-expanded={hasNames}
                    data-name={`Show names${shortcut ? ` (${shortcut})` : ''}`}
                    title={hasNames && shortcut ? `Shortcut: ${shortcut}` : undefined}
                    className={clsx(rowShape, focusRing, 'h-11 [@media(max-height:839px)]:h-[38px] text-gray-500 hover:text-white hover:bg-gray-700')}
                >
                    <ToggleIcon size={21} className="shrink-0" />
                    {hasNames && <span>Fold</span>}
                </button>
            )}
            {nameBubble}
        </nav>
    );
};
