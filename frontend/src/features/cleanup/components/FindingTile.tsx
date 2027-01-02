import clsx from 'clsx';
import { EyeOff, FileWarning, Heart } from 'lucide-react';
import { DisabledSticker, LIFTS_ON_HOVER, PICTURE, PictureSheen, STICKER, TILE_NAME, TileButton } from '../../../components/ui/PictureTile';
import { formatBytes } from '../../../utils/format';
import { shownName } from '../../../utils/shownName';
import { PackageThumbnail } from '../../library/components/PackageThumbnail';
import { RowPrivacy } from '../../library/components/RelationRow';
import { Finding } from '../cleanupFindings';
import { GOING_TONE, GoingMark, goingPicture, goingThumbnail, goingTitle } from './GoingMark';
import { MenuArea, ShowPackageMenu } from './MenuArea';

interface FindingTileProps {
    finding: Finding;
    isPicked: boolean;
    privacy: RowPrivacy;
    onToggle: () => void;
    onIgnore: () => void;
    onShowMenu: ShowPackageMenu;
}

/** One file that could go. */
export const FindingTile = ({ finding: { pkg, kind, note, isSuggested }, isPicked, privacy, onToggle, onIgnore, onShowMenu }: FindingTileProps) => {
    const name = shownName(pkg, privacy);
    const areNamesHidden = privacy.hidePackageNames || privacy.hideCreatorNames;
    // The reason can name another package.
    const reason = privacy.hidePackageNames && note.startsWith('Used by') && note !== 'Used by your own files' ? 'Used by another package' : note;
    const size = formatBytes(pkg.size, 1);
    const isWarning = kind === 'obsolete' && !isSuggested;
    return (
        <MenuArea pkg={pkg} onShowMenu={onShowMenu} title={areNamesHidden ? goingTitle(isPicked) : `${goingTitle(isPicked)}\n${pkg.filePath}\n${size}`} style={GOING_TONE} className="group/tile relative min-w-0 text-center">
            <button
                role="checkbox"
                aria-checked={isPicked}
                aria-label={`Delete ${name}. ${[reason, size].filter(Boolean).join(', ')}${pkg.isEnabled ? '' : ', disabled'}`}
                onClick={onToggle}
                className={clsx(PICTURE, LIFTS_ON_HOVER, goingPicture(isPicked))}
            >
                <PackageThumbnail
                    pkg={pkg.isCorrupt ? undefined : pkg}
                    privacy={privacy}
                    className={clsx('w-full h-full rounded-[inherit]', pkg.isCorrupt && 'bg-hatch', goingThumbnail(isPicked))}
                    fallback={pkg.isCorrupt ? <FileWarning size={26} className="text-danger" /> : undefined}
                />
                <PictureSheen />
                <GoingMark isGoing={isPicked} />
                {pkg.isFavorite && <span title="Favourite" className={clsx(STICKER, 'absolute z-[2] top-1.5 right-1.5 w-6 px-0 justify-center -rotate-[8deg]')}><Heart size={13} className="text-heart fill-current" /></span>}
                {!pkg.isEnabled && <DisabledSticker />}
            </button>
            <b className={TILE_NAME}>{name}</b>
            <small className={clsx('block truncate text-xs leading-5', isWarning ? 'text-warning' : 'text-soft')}>{kind === 'obsolete' ? reason : kind === 'online' && reason ? `${size} · ${reason.toLowerCase()}` : size}</small>
            <TileButton label={`Never suggest ${name}`} title="Never suggest this" Icon={EyeOff} onClick={onIgnore} />
        </MenuArea>
    );
};
