import { OwnUse } from '../../services/ownFiles';
import { RelationRow, RowPrivacy } from '../library/components/RelationRow';
import { OwnFilePicture } from './OwnFilePicture';
import { describeOwnFile, shownFileName } from './ownFileWords';

/** The user's own files that need something. Other devices only learn that there are some. */
export const OwnFileRows = ({ use, privacy }: { use: OwnUse; privacy: RowPrivacy }) => {
    const visible = { ...privacy, hidePackageNames: false, hideCreatorNames: false };
    const more = use.count - use.files.length;
    if (use.files.length === 0) return <p className="text-sm text-soft">Your own files use it. You can see which at the computer that runs YAVAM.</p>;
    return (
        <div>
            {use.files.map(file => (
                <RelationRow
                    key={`${file.game}/${file.folder}/${file.name}`}
                    picture={<OwnFilePicture file={file} privacy={privacy} />}
                    name={shownFileName(file, privacy)}
                    creator={describeOwnFile(file, privacy)}
                    title={privacy.hidePackageNames ? undefined : `${file.game} / ${file.folder}`}
                    privacy={visible}
                />
            ))}
            {more > 0 && <p className="text-[13px] text-soft">And {more.toLocaleString()} more</p>}
        </div>
    );
};
