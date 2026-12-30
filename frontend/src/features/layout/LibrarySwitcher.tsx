import { useRef, useState } from 'react';
import { Library } from 'lucide-react';
import { AnchoredMenu } from '../../components/ui/AnchoredMenu';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { useLibraryContext } from '../../context/LibraryContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { libraryName } from '../../utils/libraryName';
import { LibraryList } from '../library/LibraryList';

const MENU_GAP_PX = 12;

/** Opens the library list beside the rail on desktop widths, and as a bottom sheet on phones. */
export const LibrarySwitcher = () => {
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
                title={activePath ?? name}
                className="w-11 h-11 shrink-0 grid place-items-center rounded-lg bg-gray-700/50 text-gray-400 hover:text-white hover:bg-gray-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
                <Library size={21} />
            </button>
            {isPhone ? (
                <BottomSheet isOpen={anchor !== null} title="Libraries" onClose={close}>
                    <div className="overflow-y-auto p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"><LibraryList onDone={close} /></div>
                </BottomSheet>
            ) : (
                <>
                    <span aria-hidden="true" className="w-full px-1 -mt-1 text-center text-[11px] leading-[14px] text-gray-400 truncate">{name}</span>
                    {anchor && (
                        <AnchoredMenu anchor={anchor} onClose={close} triggerRef={triggerRef} role="dialog" ariaLabel="Libraries" className="w-72">
                            <LibraryList onDone={close} />
                        </AnchoredMenu>
                    )}
                </>
            )}
        </>
    );
};
