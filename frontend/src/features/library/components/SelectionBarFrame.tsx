import { ReactNode } from 'react';
import clsx from 'clsx';
import { LucideIcon, MoreHorizontal, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { formatBytes } from '../../../utils/format';

/** How many pictures of the selection are shown. */
export const FAN_SIZE = 3;
export const FAN_PICTURE = 'w-10 h-10 rounded-md border-2 border-edge';

interface BarIconProps {
    label: string;
    Icon: LucideIcon;
    onClick: (e: React.MouseEvent) => void;
    className?: string;
}

export const BarIcon = ({ label, Icon, onClick, className }: BarIconProps) => (
    <button aria-label={label} title={label} onClick={onClick} className={clsx('w-10 h-10 shrink-0 grid place-items-center rounded-full hover:bg-content/10', className ?? 'text-soft hover:text-content')}>
        <Icon size={18} />
    </button>
);

interface SelectionBarFrameProps {
    selected: { size: number }[];
    /** Small pictures of the last ones. */
    fan: ReactNode;
    /** Absent when the whole page is selected already. */
    onSelectPage?: () => void;
    onShowMenu: (e: React.MouseEvent) => void;
    onClear: () => void;
    children: ReactNode;
    /** What goes behind the menu, away from the rest. */
    trailing?: ReactNode;
}

/** What can be done with the picked packages. Sits above the page numbers, so it never covers a card. */
export const SelectionBarFrame = ({ selected, fan, onSelectPage, onShowMenu, onClear, children, trailing }: SelectionBarFrameProps) => (
    <div role="toolbar" aria-label="Selected packages" className="mx-auto max-w-full flex items-center gap-2 max-md:gap-1 py-2 pl-4 pr-2.5 rounded-3xl bg-float shadow-floating playful:animate-pop">
        <span aria-hidden="true" className="hidden min-[900px]:flex -space-x-5">{fan}</span>
        <span className="mr-1 whitespace-nowrap">
            <b className="block font-display text-[15px] leading-5 font-semibold">{selected.length.toLocaleString()}<span className="max-md:hidden"> selected</span></b>
            <small className="block text-xs text-soft">{formatBytes(selected.reduce((sum, { size }) => sum + size, 0), 1)}</small>
        </span>
        {onSelectPage && <Button variant="ghost" size="sm" onClick={onSelectPage} className="hidden min-[1100px]:inline-flex">Select the page</Button>}
        {children}
        <BarIcon label="More actions for the selection" Icon={MoreHorizontal} onClick={onShowMenu} />
        {trailing}
        <BarIcon label="Clear selection" Icon={X} onClick={onClear} />
    </div>
);
