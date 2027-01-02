import { ReactNode } from 'react';
import clsx from 'clsx';

const SIDE_PADDING = 'px-4 md:[@media(max-height:819px)]:px-3.5';

interface SidePanelProps {
    children: ReactNode;
    /** Stays in place below the scrolling part; on phones at the bottom of the screen. */
    footer?: ReactNode;
    className?: string;
}

/** The choices beside a wall of tiles. On phones its parts join the page around it. */
export const SidePanel = ({ children, footer, className }: SidePanelProps) => (
    <div className={clsx('contents md:flex md:flex-col md:w-[304px] md:shrink-0 md:mb-1 md:rounded-3xl md:bg-content/5 md:shadow-[inset_0_1.5px_0_rgb(255_255_255_/_.08)] md:overflow-hidden', className)}>
        <div className={clsx('contents md:grid md:flex-1 md:min-h-0 md:overflow-y-auto md:content-start custom-scrollbar md:gap-3.5 md:py-4 md:[@media(max-height:819px)]:gap-2.5 md:[@media(max-height:819px)]:py-2.5', SIDE_PADDING)}>
            {children}
        </div>
        {footer && (
            <div className={clsx('grid gap-3 py-3 border-t border-line/60 max-md:order-last max-md:sticky max-md:bottom-0 max-md:z-10 max-md:bg-[var(--panel,var(--surface))]', SIDE_PADDING)}>
                {footer}
            </div>
        )}
    </div>
);
