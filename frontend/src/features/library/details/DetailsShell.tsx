import { ReactNode } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, LucideIcon, X } from 'lucide-react';

export const ICON_BUTTON = 'w-11 h-11 md:w-9 md:h-9 place-items-center rounded-full text-soft hover:text-content hover:bg-content/10 disabled:opacity-30 disabled:pointer-events-none transition duration-200 ease-spring playful:hover:scale-110';
export const ACTION_SIZE = 'h-12 rounded-pill text-base';
export const SQUARE_ACTION = 'w-12 px-0 shrink-0';
export const PICTURE_AREA = 'relative aspect-square w-full md:max-h-[44vh] md:rounded-[calc(26px*var(--round))] overflow-hidden bg-raised shadow-picture';
export const DETAILS_SCROLL = 'relative flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:px-[18px]';

interface DetailsShellProps {
    /** Undefined at the start of the list. */
    onPrevious?: () => void;
    /** Undefined at the end of the list. */
    onNext?: () => void;
    onClose: () => void;
    /** More buttons in the top line. */
    buttons?: ReactNode;
    children: ReactNode;
}

/** The panel for details of one package: docked beside the grid, over it in narrow windows, and full screen on phones. */
export const DetailsShell = ({ onPrevious, onNext, onClose, buttons, children }: DetailsShellProps) => (
    <motion.aside
        aria-label="Package details"
        initial={{ x: 32, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 32, opacity: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="fixed inset-0 w-full z-50 md:absolute md:inset-y-3 md:left-auto md:right-3 md:w-[400px] md:z-20 md:rounded-3xl min-[1100px]:relative min-[1100px]:inset-auto min-[1100px]:my-3 min-[1100px]:mr-3 min-[1600px]:w-[440px] isolate shrink-0 flex flex-col overflow-hidden bg-surface md:shadow-panel"
    >
        <header className="relative shrink-0 h-[54px] px-3 flex items-center gap-1">
            <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Previous package" title="Previous package" disabled={!onPrevious} onClick={onPrevious}><ChevronLeft size={18} /></button>
            <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Next package" title="Next package" disabled={!onNext} onClick={onNext}><ChevronRight size={18} /></button>
            <span className="flex-1" />
            {buttons}
            <button className={clsx(ICON_BUTTON, 'grid')} aria-label="Close details" title="Close details" onClick={onClose}><X size={18} /></button>
        </header>
        {children}
    </motion.aside>
);

/** The open image lights the panel from behind. Blurred small and scaled up, which is far cheaper to draw than a large blur. */
export const AmbientLight = ({ source }: { source: string }) => (
    <img src={source} alt="" aria-hidden="true" referrerPolicy="no-referrer" className="absolute -z-10 -top-5 left-1/2 w-[110px] h-[130px] -ml-[55px] object-cover origin-top scale-[5] blur-[14px] saturate-150 opacity-40 pointer-events-none" />
);

export const DetailsNote = ({ Icon, title, className = 'text-soft', children }: { Icon: LucideIcon; title: string; className?: string; children: ReactNode }) => (
    <div role="note" className="rounded-lg bg-content/10 px-4 py-3 text-sm">
        <p className={clsx('flex items-center gap-1.5 font-display font-semibold', className)}><Icon size={14} />{title}</p>
        <div className="text-soft">{children}</div>
    </div>
);
