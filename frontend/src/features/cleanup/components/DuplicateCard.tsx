import clsx from 'clsx';
import { Check, EyeOff, Folder, Trash2 } from 'lucide-react';
import { formatBytes } from '../../../utils/format';
import { PackageThumbnail } from '../../library/components/PackageThumbnail';
import { RowPrivacy } from '../../library/components/DependencyRow';
import { DuplicateSet, Finding, folderOf } from '../cleanupFindings';
import { MAIN_FOLDER_LABEL } from './KeepRulePicker';
import { shownName } from './shownName';

interface CopyTileProps {
    copy: Finding;
    folder: string;
    /** Set only when the copies have different file names. */
    fileName?: string;
    isGoing: boolean;
    privacy: RowPrivacy;
    onToggle: () => void;
}

const CopyTile = ({ copy: { pkg }, folder, fileName, isGoing, privacy, onToggle }: CopyTileProps) => {
    const place = folder || MAIN_FOLDER_LABEL;
    const date = pkg.creationDate ? new Date(pkg.creationDate).toLocaleDateString() : '';
    return (
        <button
            role="checkbox"
            aria-checked={!isGoing}
            aria-label={`Keep the ${pkg.isEnabled ? '' : 'disabled '}copy of ${shownName(pkg, privacy)} in ${place}`}
            title={isGoing ? 'Will be deleted. Press to keep it.' : 'Stays. Press to delete it.'}
            onClick={onToggle}
            className="min-w-0 md:w-36 grid content-start gap-1.5 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
            <span className={clsx('relative block aspect-square rounded-lg border-2 overflow-hidden', isGoing ? 'border-red-500' : 'border-green-500')}>
                <PackageThumbnail pkg={pkg} privacy={privacy} className={clsx('w-full h-full', isGoing && 'opacity-40 grayscale')} />
                <span className={clsx('absolute top-1.5 left-1.5 w-6 h-6 rounded-full grid place-items-center text-gray-950', isGoing ? 'bg-red-500' : 'bg-green-500')}>
                    {isGoing ? <Trash2 size={13} /> : <Check size={14} strokeWidth={3} />}
                </span>
            </span>
            <span className={clsx('flex items-start gap-1 text-xs [overflow-wrap:anywhere]', folder ? 'text-gray-200' : 'text-gray-400')}><Folder size={12} className="shrink-0 mt-0.5" />{place}</span>
            {fileName && <span className="text-[11px] text-yellow-400 [overflow-wrap:anywhere]">{fileName}</span>}
            <span className="text-[11px] text-gray-500">{[date, !pkg.isEnabled && 'disabled'].filter(Boolean).join(' · ')}</span>
        </button>
    );
};

interface DuplicateCardProps {
    set: DuplicateSet;
    libraryPath: string;
    privacy: RowPrivacy;
    isPicked: (finding: Finding) => boolean;
    onToggle: (finding: Finding) => void;
    onIgnore: () => void;
}

/** Every copy of one package. Pressing a copy switches it between staying and going. */
export const DuplicateCard = ({ set: { copies }, libraryPath, privacy, isPicked, onToggle, onIgnore }: DuplicateCardProps) => {
    const { pkg } = copies[0];
    const name = shownName(pkg, privacy);
    const hasDifferentNames = new Set(copies.map(copy => copy.pkg.fileName.replace(/\.disabled$/i, '').toLowerCase())).size > 1;
    return (
        <article aria-label={name} className="max-w-full p-3 grid gap-2.5 content-start rounded-xl bg-gray-800 border border-gray-700">
            <header className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-gray-200">{name}</h3>
                    {copies.every(isPicked)
                        ? <p className="text-xs text-red-400">No copy stays</p>
                        : <p className="truncate text-xs text-gray-500">{!privacy.hideCreatorNames && `${pkg.meta.creator} · `}v{pkg.meta.version} · {copies.length} × {formatBytes(pkg.size, 1)}</p>}
                </div>
                <button onClick={onIgnore} aria-label={`Never suggest ${name}`} title="Never suggest this" className="w-9 h-9 md:w-7 md:h-7 shrink-0 grid place-items-center rounded text-gray-500 hover:text-white hover:bg-gray-700"><EyeOff size={14} /></button>
            </header>
            <div className="grid grid-cols-2 md:flex md:flex-wrap gap-2.5">
                {copies.map(copy => (
                    <CopyTile
                        key={copy.pkg.filePath}
                        copy={copy}
                        folder={folderOf(copy.pkg, libraryPath)}
                        fileName={hasDifferentNames && !privacy.hidePackageNames && !privacy.hideCreatorNames ? copy.pkg.fileName : undefined}
                        isGoing={isPicked(copy)}
                        privacy={privacy}
                        onToggle={() => onToggle(copy)}
                    />
                ))}
            </div>
        </article>
    );
};
