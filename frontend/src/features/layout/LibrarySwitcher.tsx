import { useRef, useState } from 'react';
import clsx from 'clsx';
import { Library } from 'lucide-react';
import { AnchoredMenu } from '../../components/ui/AnchoredMenu';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { PercentOutline } from '../../components/ui/PercentRing';
import { usePackageContext } from '../../context/PackageContext';
import { scanPercent } from '../../utils/scanProgress';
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
    const { scanReport, scanStages } = usePackageContext();
    const percent = scanReport?.state === 'running' ? scanPercent(scanStages) : null;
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
                aria-label={`Libraries, now ${name}${percent === null ? '' : `. Scanning, ${percent}%`}`}
                data-name={`Libraries, ${name} is open${percent === null ? '' : `. Scanning, ${percent}%`}`}
                title={isInRail && !hasName ? undefined : activePath ?? name}
                className={clsx(
                    'shrink-0 flex items-center rounded-xl text-soft hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-content',
                    isInRail && 'w-full gap-3 text-left',
                )}
            >
                <span className={clsx('relative shrink-0 grid place-items-center rounded-full bg-raised bg-sheen', isInRail ? 'w-[46px] h-[46px]' : 'w-11 h-11')}>
                    <Library size={21} />
                    {percent !== null && <PercentOutline percent={percent} />}
                </span>
                {hasName && (
                    <span className="min-w-0">
                        <span className="block text-[11.5px] leading-[14px] font-semibold text-muted truncate">Current library</span>
                        <span className="block font-display text-base leading-5 font-semibold text-content truncate">{name}</span>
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
