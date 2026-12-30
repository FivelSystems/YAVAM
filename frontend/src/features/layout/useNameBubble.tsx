import { useState } from 'react';

const BUBBLE_GAP_PX = 10;

interface Bubble {
    name: string;
    x: number;
    y: number;
}

/**
 * Shows the `data-name` of a pointed-at or focused descendant beside the container, at once.
 * A browser tooltip takes a second, which is too slow when icons are all there is.
 */
export const useNameBubble = (isEnabled: boolean) => {
    const [bubble, setBubble] = useState<Bubble | null>(null);
    const hide = () => setBubble(null);

    const show = (e: React.SyntheticEvent<HTMLElement>) => {
        const target = (e.target as HTMLElement).closest<HTMLElement>('[data-name]');
        if (!isEnabled || !target?.dataset.name) return hide();
        const box = target.getBoundingClientRect();
        setBubble({
            name: target.dataset.name,
            x: e.currentTarget.getBoundingClientRect().right + BUBBLE_GAP_PX,
            y: box.top + box.height / 2,
        });
    };

    return {
        handlers: {
            onPointerOver: show,
            onPointerLeave: hide,
            onPointerDown: hide,
            onFocus: (e: React.FocusEvent<HTMLElement>) => { if (e.target.matches(':focus-visible')) show(e); },
            onBlur: hide,
        },
        nameBubble: isEnabled && bubble && (
            <span
                aria-hidden="true"
                style={{ left: bubble.x, top: bubble.y }}
                className="fixed z-50 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-gray-100 text-gray-900 text-sm font-medium whitespace-nowrap shadow-xl pointer-events-none"
            >
                {bubble.name}
            </span>
        ),
    };
};
