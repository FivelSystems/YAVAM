import { useState } from 'react';

const BUBBLE_GAP_PX = 10;
/** Covers the widest space between two items, a divider, so the name does not blink on the way across. */
const REACH_PX = 24;

interface Bubble {
    name: string;
    x: number;
    top: number;
    bottom: number;
}

/**
 * Shows the `data-name` of a pointed-at or focused descendant beside the container, at once.
 * A browser tooltip takes a second, which is too slow when icons are all there is.
 */
export const useNameBubble = (isEnabled: boolean) => {
    const [bubble, setBubble] = useState<Bubble | null>(null);
    const hide = () => setBubble(null);

    const show = (container: HTMLElement, item: HTMLElement) => {
        const { top, bottom } = item.getBoundingClientRect();
        const name = item.dataset.name ?? '';
        const x = container.getBoundingClientRect().right + BUBBLE_GAP_PX;
        setBubble(shown => shown?.name === name && shown.top === top && shown.x === x ? shown : { name, x, top, bottom });
    };

    const itemAt = (e: React.SyntheticEvent) => (e.target as HTMLElement).closest<HTMLElement>('[data-name]');

    const follow = (e: React.PointerEvent<HTMLElement>) => {
        if (!isEnabled) return;
        const item = itemAt(e);
        if (item) return show(e.currentTarget, item);
        const { clientY } = e;
        setBubble(shown => shown && clientY > shown.top - REACH_PX && clientY < shown.bottom + REACH_PX ? shown : null);
    };

    return {
        handlers: {
            onPointerMove: follow,
            onPointerLeave: hide,
            onPointerDown: hide,
            onFocus: (e: React.FocusEvent<HTMLElement>) => {
                const item = itemAt(e);
                if (isEnabled && item && e.target.matches(':focus-visible')) show(e.currentTarget, item);
            },
            onBlur: hide,
        },
        nameBubble: isEnabled && bubble && (
            <span
                aria-hidden="true"
                style={{ left: bubble.x, top: (bubble.top + bubble.bottom) / 2 }}
                className="fixed z-50 -translate-y-1/2 px-3 py-1.5 rounded-full bg-content text-inverse text-sm font-semibold whitespace-nowrap shadow-floating pointer-events-none"
            >
                {bubble.name}
            </span>
        ),
    };
};
