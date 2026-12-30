import clsx from 'clsx';
import { Compass, LayoutGrid, LucideIcon, PocketKnife, Settings, Sparkles, Users } from 'lucide-react';
import { useIsPhone } from '../../hooks/useIsPhone';
import { CATEGORIES, useCategoryShortcuts } from '../library/categories';
import { LibrarySwitcher } from './LibrarySwitcher';

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400';

interface NavButtonProps {
    label: string;
    Icon: LucideIcon;
    onClick?: () => void;
    isCurrent?: boolean;
    /** A planned screen. Stays focusable, so its tooltip and label also reach keyboard and screen reader users. */
    isComingSoon?: boolean;
}

/** An icon with a tooltip on desktop widths, an icon over its label on phones. */
const NavButton = ({ label, Icon, onClick, isCurrent = false, isComingSoon = false }: NavButtonProps) => (
    <button
        onClick={onClick}
        aria-current={isCurrent ? 'page' : undefined}
        aria-disabled={isComingSoon || undefined}
        aria-label={isComingSoon ? `${label}, coming soon` : label}
        title={isComingSoon ? `${label}: coming soon` : label}
        className={clsx(
            'h-14 flex-1 min-w-0 md:w-11 md:h-11 md:flex-none flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors',
            focusRing,
            isComingSoon ? 'text-gray-600 cursor-not-allowed'
                : isCurrent ? 'text-blue-400 md:bg-blue-600/20'
                : 'text-gray-400 hover:text-white hover:bg-gray-700',
        )}
    >
        <Icon size={21} />
        <span className="md:hidden text-[11px] leading-[14px]">{label}</span>
    </button>
);

const RailDivider = () => <hr className="w-7 my-1 shrink-0 border-gray-700" />;

/** In windows too low for seven labels, the labels become tooltips. */
const CategoryShortcuts = () => {
    const { isActive, pick } = useCategoryShortcuts();
    return (
        <div role="group" aria-label="Categories" className="flex-1 min-h-0 w-full flex flex-col items-center gap-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CATEGORIES.map(({ type, label, Icon }) => (
                <button
                    key={type}
                    aria-pressed={isActive(type)}
                    aria-label={label}
                    title={label}
                    onClick={() => pick(type)}
                    className={clsx(
                        'w-[54px] h-12 [@media(max-height:839px)]:h-9 shrink-0 flex flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] leading-[14px] transition-colors focus-visible:ring-inset',
                        focusRing,
                        isActive(type) ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-700',
                    )}
                >
                    <Icon size={19} />
                    <span className="[@media(max-height:839px)]:hidden">{label}</span>
                </button>
            ))}
        </div>
    );
};

/**
 * Main navigation: a rail on the left on desktop widths, a bar at the bottom on
 * phones, where the toolbar holds the libraries and categories. The package grid
 * is the only screen so far, so Library always marks the current one and shows
 * every category again.
 */
export const NavigationRail = ({ onOpenSettings }: { onOpenSettings: () => void }) => {
    const isPhone = useIsPhone();
    const { showAll } = useCategoryShortcuts();

    return (
        <nav
            aria-label="Main"
            className="shrink-0 flex items-center bg-gray-800 border-t border-gray-700 px-1 pb-[env(safe-area-inset-bottom)] md:w-[60px] md:flex-col md:gap-1.5 md:px-0 md:py-3 md:border-r"
        >
            {!isPhone && <><LibrarySwitcher /><RailDivider /></>}
            <NavButton label="Library" Icon={LayoutGrid} onClick={showAll} isCurrent />
            <NavButton label="Creators" Icon={Users} isComingSoon />
            <NavButton label="Discover" Icon={Compass} isComingSoon />
            <NavButton label="Cleanup" Icon={Sparkles} isComingSoon />
            {!isPhone && <><RailDivider /><CategoryShortcuts /></>}
            <NavButton label="Pocket" Icon={PocketKnife} isComingSoon />
            <NavButton label="Settings" Icon={Settings} onClick={onOpenSettings} />
        </nav>
    );
};
