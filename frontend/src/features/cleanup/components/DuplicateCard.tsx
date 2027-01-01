import clsx from 'clsx';
import { EyeOff, Folder, Trash2 } from 'lucide-react';
import { DisabledSticker, LIFTS_ON_HOVER, PICKED_PICTURE, PICTURE, PictureSheen, TileTick } from '../../../components/ui/PictureTile';
import { TILE_CARD } from '../../../components/ui/TileWall';
import { toneStyle } from '../../../components/ui/toneStyle';
import { formatBytes } from '../../../utils/format';
import { shownName } from '../../../utils/shownName';
import { PackageThumbnail } from '../../library/components/PackageThumbnail';
import { RowPrivacy } from '../../library/components/RelationRow';
import { describeStaying, DuplicateSet, Finding, packageFileId, shownFolder } from '../cleanupFindings';
import { MenuArea, ShowPackageMenu } from './MenuArea';

interface CopyTileProps {
    copy: Finding;
    /** Set only when the copies have different file names. */
    fileName?: string;
    isGoing: boolean;
    privacy: RowPrivacy;
    onToggle: () => void;
    onShowMenu: ShowPackageMenu;
}

const CopyTile = ({ copy: { pkg, folder }, fileName, isGoing, privacy, onToggle, onShowMenu }: CopyTileProps) => {
    const place = shownFolder(folder);
    const date = pkg.creationDate ? new Date(pkg.creationDate).toLocaleDateString() : '';
    return (
        <MenuArea pkg={pkg} onShowMenu={onShowMenu} className="min-w-0 text-center" style={toneStyle(isGoing ? 'var(--danger)' : 'var(--go)')}>
            <button
                role="checkbox"
                aria-checked={!isGoing}
                aria-label={`Keep the ${pkg.isEnabled ? '' : 'disabled '}copy of ${shownName(pkg, privacy)} in ${place}`}
                title={isGoing ? 'Will be deleted. Press to keep it.' : 'Stays. Press to delete it.'}
                onClick={onToggle}
                className={clsx(PICTURE, PICKED_PICTURE, LIFTS_ON_HOVER)}
            >
                <PackageThumbnail pkg={pkg} privacy={privacy} className={clsx('w-full h-full rounded-[inherit]', isGoing && 'saturate-[.35] brightness-[.6]')} />
                <PictureSheen />
                <TileTick key={String(isGoing)} isOn icon={isGoing ? <Trash2 size={13} strokeWidth={2.6} /> : undefined} />
                {!pkg.isEnabled && <DisabledSticker />}
            </button>
            <b className={clsx('line-clamp-2 font-display text-[13.5px] leading-[17px] font-medium [overflow-wrap:anywhere]', folder ? 'text-content' : 'text-soft')}>
                <Folder size={13} className="inline -mt-0.5 mr-1 max-md:hidden" />{place}
            </b>
            {fileName && <small className="block text-xs leading-4 text-warning [overflow-wrap:anywhere]">{fileName}</small>}
            {date && <small className="block truncate text-xs leading-4 text-soft">{date}</small>}
        </MenuArea>
    );
};

interface DuplicateCardProps {
    set: DuplicateSet;
    /** How many copies fit side by side. */
    across: number;
    privacy: RowPrivacy;
    isPicked: (finding: Finding) => boolean;
    onToggle: (finding: Finding) => void;
    onIgnore: () => void;
    onShowMenu: ShowPackageMenu;
}

/** Every copy of one package. Pressing a copy switches it between staying and going. */
export const DuplicateCard = ({ set: { copies }, across, privacy, isPicked, onToggle, onIgnore, onShowMenu }: DuplicateCardProps) => {
    const { pkg } = copies[0];
    const name = shownName(pkg, privacy);
    const hasDifferentNames = new Set(copies.map(copy => packageFileId(copy.pkg))).size > 1;
    const warning = describeStaying(copies, isPicked);
    return (
        <article aria-label={name} className={TILE_CARD} style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}>
            <header className="col-span-full flex items-center gap-1 pt-1 pl-2 max-md:pl-1">
                <div className="min-w-0 flex-1">
                    <h3 className="truncate text-base leading-[21px] font-medium text-content">{name}</h3>
                    {warning
                        ? <p className={clsx('text-[12.5px] leading-[17px] font-bold', copies.every(isPicked) ? 'text-danger' : 'text-warning')}>{warning}</p>
                        : <p className="truncate text-[12.5px] leading-[17px] text-soft">{!privacy.hideCreatorNames && `${pkg.meta.creator} · `}v{pkg.meta.version} · {copies.length} × {formatBytes(pkg.size, 1)}</p>}
                </div>
                <button onClick={onIgnore} aria-label={`Never suggest ${name}`} title="Never suggest this" className="w-9 h-9 md:w-7 md:h-7 shrink-0 grid place-items-center rounded-full text-muted hover:text-content hover:bg-content/10"><EyeOff size={14} /></button>
            </header>
            {copies.map(copy => (
                <CopyTile
                    key={copy.pkg.filePath}
                    copy={copy}
                    fileName={hasDifferentNames && !privacy.hidePackageNames && !privacy.hideCreatorNames ? copy.pkg.fileName : undefined}
                    isGoing={isPicked(copy)}
                    privacy={privacy}
                    onToggle={() => onToggle(copy)}
                    onShowMenu={onShowMenu}
                />
            ))}
        </article>
    );
};
