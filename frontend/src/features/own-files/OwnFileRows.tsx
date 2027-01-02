import { Clapperboard, FileText, LucideIcon, Palette, PersonStanding, Shirt, UserRound, Waves } from 'lucide-react';
import { OwnFileKind, OwnUse } from '../../services/ownFiles';
import { RELATION_PICTURE, RelationRow, RowPrivacy } from '../library/components/RelationRow';
import { describeOwnFile, shownFileName } from './ownFileWords';

const ICONS: Record<OwnFileKind, LucideIcon> = { scene: Clapperboard, look: UserRound, pose: PersonStanding, clothing: Shirt, hair: Waves, skin: Palette, file: FileText };

/** The user's own files that need something. Other devices only learn that there are some. */
export const OwnFileRows = ({ use, privacy }: { use: OwnUse; privacy: RowPrivacy }) => {
    const visible = { ...privacy, hidePackageNames: false, hideCreatorNames: false };
    const more = use.count - use.files.length;
    if (use.files.length === 0) return <p className="text-sm text-soft">Your own files use it. You can see which at the computer that runs YAVAM.</p>;
    return (
        <div>
            {use.files.map(file => {
                const Icon = ICONS[file.kind] ?? FileText;
                return (
                    <RelationRow
                        key={`${file.game}/${file.folder}/${file.name}`}
                        picture={<span className={`${RELATION_PICTURE} grid place-items-center bg-content/10 text-soft`}><Icon size={19} /></span>}
                        name={shownFileName(file, privacy)}
                        creator={describeOwnFile(file, privacy)}
                        title={privacy.hidePackageNames ? undefined : `${file.game} / ${file.folder}`}
                        privacy={visible}
                    />
                );
            })}
            {more > 0 && <p className="text-[13px] text-soft">And {more.toLocaleString()} more</p>}
        </div>
    );
};
