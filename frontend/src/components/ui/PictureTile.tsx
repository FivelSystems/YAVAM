import { ReactNode } from 'react';
import clsx from 'clsx';
import { Check, LucideIcon, Moon } from 'lucide-react';

export const PICTURE = 'relative block w-full aspect-square mb-1.5 rounded-xl shadow-picture transition duration-300 ease-spring';
export const PICKED_PICTURE = 'outline outline-4 outline-[var(--tone)] scale-[.94]';
export const LIFTS_ON_HOVER = 'playful:hover:-translate-y-1 playful:hover:-rotate-[.9deg]';
export const TILE_NAME = 'block truncate font-display text-sm leading-[19px] font-medium text-content';
export const STICKER = 'inline-flex items-center gap-1 h-6 px-2 rounded-md border-2 border-soft bg-float font-display text-xs font-semibold text-content shadow-sticker';

export const PictureSheen = () => <span className="absolute inset-0 rounded-[inherit] bg-sheen pointer-events-none" />;

/** The mark in the corner of a picture that is itself the checkbox. */
export const TileTick = ({ isOn, icon = <Check size={14} strokeWidth={3} /> }: { isOn: boolean; icon?: ReactNode }) => (
    <span aria-hidden="true" className={clsx('absolute z-[1] top-[7px] left-[7px] w-6 h-6 grid place-items-center rounded-md', isOn ? 'bg-[var(--tone)] text-[var(--tone-ink)] playful:animate-squish' : 'bg-black/60 shadow-[inset_0_0_0_1.5px_rgb(255_255_255_/_.8)]')}>
        {isOn && icon}
    </span>
);

export const DisabledSticker = () => <span className={clsx(STICKER, 'absolute z-[2] left-1 bottom-1.5 -rotate-[4deg] max-md:w-6 max-md:px-0 max-md:justify-center')}><Moon size={12} /><span className="max-md:hidden">Disabled</span></span>;

interface TileButtonProps {
    label: string;
    title: string;
    Icon: LucideIcon;
    onClick: () => void;
}

/** A second action of a tile, on its picture. Needs `group/tile` around it. */
export const TileButton = ({ label, title, Icon, onClick }: TileButtonProps) => (
    <button
        aria-label={label}
        title={title}
        onClick={onClick}
        className="absolute z-[3] right-1.5 top-0 mt-[calc(100%-34px)] w-7 h-7 grid place-items-center rounded-full bg-black/75 text-white md:opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100"
    >
        <Icon size={14} />
    </button>
);
