import { ChevronDown, Library, RefreshCw } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useLibraryContext } from '../../../context/LibraryContext';
import { usePackageContext } from '../../../context/PackageContext';
import { useLibraryAccess } from '../../../hooks/useLibraryAccess';
import { countOf } from '../../../utils/countOf';
import { formatBytes } from '../../../utils/format';
import { useLibraryWindow } from '../../library-manager/LibraryWindowContext';

/** Says which library is being cleaned up, and leads to another one. */
export const CleanupHeader = () => {
    const { activeLibraryPath, nameOf } = useLibraryContext();
    const { libraryPackages: packages, loading, scanPackages } = usePackageContext();
    const { canEdit } = useLibraryAccess();
    const { open } = useLibraryWindow();
    const name = activeLibraryPath ? nameOf(activeLibraryPath) : 'No library';
    return (
        <header className="shrink-0 flex items-center gap-3 min-h-[66px] md:min-h-[84px] px-3 md:px-6 py-2 md:pt-2.5 md:pb-1.5">
            <h1 className="text-2xl leading-7 md:text-[30px] md:leading-9 font-semibold text-content">Cleanup</h1>
            <button
                onClick={() => open('libraries')}
                aria-haspopup="dialog"
                aria-label={`Cleaning up ${name}. Choose another library`}
                title={activeLibraryPath}
                className="min-w-0 flex items-center gap-2.5 h-11 md:h-12 pl-1.5 pr-3.5 rounded-pill text-left bg-[color-mix(in_srgb,var(--accent)_16%,var(--raised))] hover:bg-[color-mix(in_srgb,var(--accent)_26%,var(--raised))] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--accent)_55%,transparent)] transition-transform duration-200 ease-spring active:scale-[.96]"
            >
                <span className="w-8 h-8 md:w-9 md:h-9 shrink-0 grid place-items-center rounded-full bg-accent text-accent-ink"><Library size={18} /></span>
                <span className="min-w-0">
                    <small className="block text-[11.5px] leading-[14px] text-soft">Library</small>
                    <b className="block truncate font-display text-base leading-[19px] font-semibold text-content">{name}</b>
                </span>
                <ChevronDown size={16} className="shrink-0 text-soft" />
            </button>
            <p className="flex-1 min-w-0 text-[13px] leading-[18px] text-soft max-md:invisible">
                <span className="block truncate">{countOf(packages.length, 'package')} · {formatBytes(packages.reduce((sum, { size }) => sum + size, 0), 1)}</span>
                <span className="block truncate text-muted max-lg:hidden">{activeLibraryPath}</span>
            </p>
            {canEdit(activeLibraryPath) && (
                <Button variant="ghost" aria-label="Scan again" disabled={loading} icon={<RefreshCw size={16} />} className="max-md:px-3" onClick={() => void scanPackages('requested')}>
                    <span className="max-md:hidden">Scan again</span>
                </Button>
            )}
        </header>
    );
};
