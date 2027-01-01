import clsx from 'clsx';
import { Library } from 'lucide-react';
import { PercentOutline } from '../../components/ui/PercentRing';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { scanPercent } from '../../utils/scanProgress';
import { useLibraryWindow } from '../library-manager/LibraryWindowContext';

interface LibrarySwitcherProps {
    isInRail?: boolean;
    /** Shows the open library's name beside the icon. */
    hasName?: boolean;
}

/** Names what is open and leads to the libraries window. */
export const LibrarySwitcher = ({ isInRail = false, hasName = false }: LibrarySwitcherProps) => {
    const { libraries, activeLibraryPath, shownLibraries, isMixed, nameOf } = useLibraryContext();
    const { scanReport, scanStages } = usePackageContext();
    const { window: currentWindow, open } = useLibraryWindow();
    const percent = scanReport?.state === 'running' ? scanPercent(scanStages) : null;
    const name = isMixed ? (shownLibraries.length === libraries.length ? 'All libraries' : `${shownLibraries.length} libraries`)
        : activeLibraryPath ? nameOf(activeLibraryPath) : 'No library';
    const scanning = percent === null ? '' : `. Scanning, ${percent}%`;

    return (
        <button
            onClick={() => open('libraries')}
            aria-haspopup="dialog"
            aria-expanded={currentWindow?.name === 'libraries'}
            aria-label={`Libraries, now ${name}${scanning}`}
            data-name={`Libraries, ${name} ${isMixed ? 'are' : 'is'} open${scanning}`}
            title={isInRail && !hasName ? undefined : name}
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
                    <span className="block text-[11.5px] leading-[14px] font-semibold text-muted truncate">{isMixed ? 'Shown together' : 'Current library'}</span>
                    <span className="block font-display text-base leading-5 font-semibold text-content truncate">{name}</span>
                </span>
            )}
        </button>
    );
};
