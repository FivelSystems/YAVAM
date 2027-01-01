import clsx from 'clsx';

/** The square picture of a grid card. It lifts while the card is pointed at. */
export const pictureShape = ({ isOpen = false, isChecked = false }: { isOpen?: boolean; isChecked?: boolean }) => clsx(
    'relative aspect-square rounded-pill bg-raised shadow-picture transition duration-300 ease-spring',
    isChecked ? 'outline outline-4 outline-accent scale-[.94]'
        : isOpen ? 'outline outline-4 outline-content'
        : 'group-hover:shadow-picture-lifted playful:group-hover:-translate-y-1 playful:group-hover:-rotate-[.7deg] playful:group-hover:scale-[1.015]',
);

export const STICKER_SHAPE = 'inline-flex items-center gap-1 rounded-lg font-display font-semibold leading-none whitespace-nowrap shadow-sticker transition-transform duration-300 ease-spring';
export const QUIET_STICKER = 'bg-float text-content border-soft';
/** Where a sticker sits on a grid card, and at the end of a list row. */
export const STICKER_ON_CARD = 'absolute z-10 h-[26px] px-2.5 text-[12.5px] border-[2.5px] rotate-[4deg] max-md:left-2 max-md:bottom-2 md:-top-[7px] md:-right-[5px] playful:group-hover:-rotate-3 playful:group-hover:scale-105';
export const STICKER_IN_ROW = 'shrink-0 h-6 px-2.5 text-xs border-2 -rotate-[1.5deg]';

export const POCKET_MARK_ON_CARD = 'absolute z-10 bottom-2.5 right-2.5 pointer-events-none md:[@media(hover:hover)]:group-hover:hidden';
export const MENU_BUTTON_ON_CARD = 'md:[@media(hover:hover)]:hidden absolute z-10 top-2 right-2 p-1.5 rounded-full bg-surface/80 text-content';
export const MENU_BUTTON_IN_ROW = 'md:[@media(hover:hover)]:hidden shrink-0 p-2 rounded-full text-soft';

/** Laid out the same for packages on this computer and online. */
export const LIST_CLASS = 'flex flex-col gap-0.5 px-2 md:px-4 pt-3 pb-10';
export const GRID_CLASS = 'grid gap-x-2.5 gap-y-3 md:gap-x-5 md:gap-y-6 px-3 md:px-6 pt-3 pb-10';
export const gridColumns = (isPhone: boolean, gridSize: number) => (isPhone ? 'repeat(2, minmax(0, 1fr))' : `repeat(auto-fill, minmax(${gridSize}px, 1fr))`);
