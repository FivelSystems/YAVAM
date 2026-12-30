import { useRef, useState } from 'react';
import clsx from 'clsx';
import { Library } from 'lucide-react';
import { AnchoredMenu } from '../../components/ui/AnchoredMenu';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { useLibraryContext } from '../../context/LibraryContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { libraryName } from '../../utils/libraryName';
import { LibraryList } from '../library/LibraryList';

const MENU_GAP_PX = 12;

interface LibrarySwitcherProps {
    isInRail?: boolean;
    /** Shows the open library's name beside the icon. */
    hasName?: boolean;
}

/** Opens the library list beside the rail on desktop widths, and as a bottom sheet on phones. */
export const LibrarySwitcher = ({ isInRail = false, hasName = false }: LibrarySwitcherProps) => {
    const { libraries, activeLibIndex } = useLibraryContext();
    const isPhone = useIsPhone();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
    const activePath = libraries[activeLibIndex];
    const name = activePath ? libraryName(activePath) : 'No library';
    const close = () => setAnchor(null);

    const toggle = () => {
        const box = triggerRef.current?.getBoundingClientRect();
        setAnchor(anchor || !box ? null : { x: box.right + MENU_GAP_PX, y: box.top });
    };

    return (
        <>
            <button
                ref={triggerRef}
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={anchor !== null}
                aria-label={`Libraries, now ${name}`}
                data-name={`Libraries, ${name} is open`}
                title={isInRail && !hasName ? undefined : activePath ?? name}
                className={clsx(
                    'h-11 shrink-0 flex items-center rounded-lg bg-gray-700/50 text-gray-400 hover:text-white hover:bg-gray-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400',
                    isInRail ? 'w-full gap-3.5 px-[13px] text-left' : 'w-11 justify-center',
                )}
            >
                <Library size={21} className="shrink-0" />
                {hasName && (
                    <span className="min-w-0">
                        <span className="block text-[11px] leading-[14px] text-gray-500 truncate">Current library</span>
                        <span className="block text-sm leading-5 font-medium text-gray-200 truncate">{name}</span>
                    </span>
                )}
            </button>
            {isPhone ? (
                <BottomSheet isOpen={anchor !== null} title="Libraries" onClose={close}>
                    <div className="overflow-y-auto p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"><LibraryList onDone={close} /></div>
                </BottomSheet>
            ) : anchor && (
                <AnchoredMenu anchor={anchor} onClose={close} triggerRef={triggerRef} role="dialog" ariaLabel="Libraries" className="w-72">
                    <LibraryList onDone={close} />
                </AnchoredMenu>
            )}
        </>
    );
};
