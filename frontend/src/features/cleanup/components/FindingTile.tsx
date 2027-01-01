import clsx from 'clsx';
import { Check, EyeOff, FileWarning } from 'lucide-react';
import { formatBytes } from '../../../utils/format';
import { PackageThumbnail } from '../../library/components/PackageThumbnail';
import { RowPrivacy } from '../../library/components/DependencyRow';
import { Finding } from '../cleanupFindings';
import { shownName } from './shownName';

interface FindingTileProps {
    finding: Finding;
    isPicked: boolean;
    privacy: RowPrivacy;
    onToggle: () => void;
    onIgnore: () => void;
}

/** One file that could go. Ticked means it will be deleted. */
export const FindingTile = ({ finding: { pkg, kind, note, isSuggested }, isPicked, privacy, onToggle, onIgnore }: FindingTileProps) => {
    const name = shownName(pkg, privacy);
    // The reason can name another package.
    const reason = privacy.hidePackageNames && note.startsWith('Used by') ? 'Used by another package' : note;
    return (
        <article className="relative min-w-0">
            <button
                role="checkbox"
                aria-checked={isPicked}
                aria-label={`Delete ${name}. ${reason}`}
                title={privacy.hidePackageNames || privacy.hideCreatorNames ? undefined : pkg.filePath}
                onClick={onToggle}
                className="w-full grid gap-1.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
                <span className={clsx('relative block aspect-square rounded-lg border-2 overflow-hidden', isPicked ? 'border-red-500' : 'border-gray-700')}>
                    <PackageThumbnail
                        pkg={pkg.isCorrupt ? undefined : pkg}
                        privacy={privacy}
                        className={clsx('w-full h-full', isPicked && 'opacity-60')}
                        fallback={pkg.isCorrupt ? <FileWarning size={28} className="text-red-500/70" /> : undefined}
                    />
                    <span className={clsx('absolute top-1.5 left-1.5 w-6 h-6 rounded-full border-2 grid place-items-center', isPicked ? 'bg-red-500 border-red-500 text-gray-950' : 'bg-gray-900/70 border-gray-400')}>
                        {isPicked && <Check size={14} strokeWidth={3} />}
                    </span>
                </span>
                <span className="truncate text-sm text-gray-200">{name}</span>
                <span className={clsx('text-xs', kind === 'obsolete' && !isSuggested ? 'text-yellow-400' : 'text-gray-500')}>{reason}</span>
                <span className="text-[11px] text-gray-500">{formatBytes(pkg.size, 1)}{!pkg.isEnabled && ' · disabled'}</span>
            </button>
            <button onClick={onIgnore} aria-label={`Never suggest ${name}`} title="Never suggest this" className="absolute top-1.5 right-1.5 w-9 h-9 md:w-7 md:h-7 grid place-items-center rounded-full bg-gray-900/80 text-gray-400 hover:text-white"><EyeOff size={14} /></button>
        </article>
    );
};
