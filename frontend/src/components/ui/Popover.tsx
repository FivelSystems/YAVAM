import { useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';
import { useDismissOnOutsideInteraction } from '../../hooks/useDismissOnOutsideInteraction';
import { useIsPhone } from '../../hooks/useIsPhone';
import { BottomSheet } from './BottomSheet';

interface PopoverProps {
    isOpen: boolean;
    title: string;
    onClose: () => void;
    /** The button that toggles it. Pressing it is not an outside press, and focus returns to it. */
    triggerRef: React.RefObject<HTMLElement>;
    /** Which edge of the trigger's wrapper the panel lines up with. */
    align?: 'left' | 'right';
    className?: string;
    children: React.ReactNode;
}

const DropPanel = ({ title, onClose, triggerRef, align = 'left', className, children }: Omit<PopoverProps, 'isOpen'>) => {
    const panelRef = useRef<HTMLDivElement>(null);
    useDismissOnOutsideInteraction({ insideRefs: [panelRef, triggerRef], onDismiss: onClose, closesOnScroll: false });

    useLayoutEffect(() => {
        const panel = panelRef.current;
        panel?.focus();
        return () => {
            if (panel?.contains(document.activeElement)) triggerRef.current?.focus();
        };
    }, [triggerRef]);

    return (
        <div
            ref={panelRef}
            role="dialog"
            aria-label={title}
            tabIndex={-1}
            className={clsx(
                'absolute top-full mt-2 z-50 flex flex-col max-h-[calc(100vh-8rem)] bg-gray-800 border border-gray-700 rounded-lg shadow-xl outline-none',
                align === 'right' ? 'right-0' : 'left-0',
                className,
            )}
        >
            {children}
        </div>
    );
};

/**
 * A panel dropped below its trigger on desktop widths, and a bottom sheet on
 * phones. Place it next to the trigger inside a `relative` wrapper.
 */
export const Popover = ({ isOpen, ...panel }: PopoverProps) => {
    const isPhone = useIsPhone();
    if (isPhone) return <BottomSheet isOpen={isOpen} title={panel.title} onClose={panel.onClose}>{panel.children}</BottomSheet>;
    return isOpen ? <DropPanel {...panel} /> : null;
};
