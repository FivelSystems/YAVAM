import { CSSProperties, ReactNode } from 'react';
import clsx from 'clsx';

interface PercentRingProps {
    percent: number;
    className?: string;
    children?: ReactNode;
}

const RING_CLASS = 'rounded-full bg-[conic-gradient(var(--accent-hi),var(--accent)_var(--percent),color-mix(in_srgb,var(--text)_16%,var(--float))_0)]';

/** A ring that fills clockwise around its content. */
export const PercentRing = ({ percent, className, children }: PercentRingProps) => (
    <span style={{ '--percent': `${percent}%` } as CSSProperties} className={clsx(RING_CLASS, 'shrink-0 grid place-items-center w-[50px] h-[50px] p-[5px] shadow-sticker', className)}>
        <span className="w-full h-full flex items-baseline justify-center rounded-full bg-float font-display text-sm leading-10 font-semibold text-content tabular-nums">{children}</span>
    </span>
);

/** The ring alone, laid around the edge of a parent that is `relative`. */
export const PercentOutline = ({ percent }: { percent: number }) => (
    <span
        aria-hidden="true"
        style={{ '--percent': `${percent}%` } as CSSProperties}
        className={clsx(RING_CLASS, 'absolute -inset-[5px] pointer-events-none [mask:radial-gradient(closest-side,transparent_calc(100%-4.5px),#000_calc(100%-4px))]')}
    />
);
