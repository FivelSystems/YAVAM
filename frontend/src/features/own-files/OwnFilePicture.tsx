import { useEffect, useState } from 'react';
import { Clapperboard, FileText, LucideIcon, Palette, PersonStanding, Shirt, UserRound, Waves } from 'lucide-react';
import { fetchOwnFilePicture } from '../../services/ownFileFolders';
import { OwnFile, OwnFileKind } from '../../services/ownFiles';
import { RELATION_PICTURE, RowPrivacy } from '../library/components/RelationRow';
import { getBlurStyle } from '../library/utils';

const ICONS: Record<OwnFileKind, LucideIcon> = { scene: Clapperboard, look: UserRound, pose: PersonStanding, clothing: Shirt, hair: Waves, skin: Palette, file: FileText };

/** The picture the game saved beside the file, or an icon for its kind. */
export const OwnFilePicture = ({ file, privacy }: { file: OwnFile; privacy: RowPrivacy }) => {
    const [source, setSource] = useState('');
    const Icon = ICONS[file.kind] ?? FileText;
    useEffect(() => {
        let isCurrent = true;
        setSource('');
        fetchOwnFilePicture(file.path)
            .then(picture => { if (isCurrent) setSource(picture); })
            .catch(error => console.error('Could not load the picture of an own file:', error));
        return () => { isCurrent = false; };
    }, [file.path]);
    return (
        <span className={`${RELATION_PICTURE} overflow-hidden grid place-items-center bg-content/10 text-soft`}>
            {source ? <img src={source} alt="" style={getBlurStyle(privacy.censorThumbnails, privacy.blurAmount)} className="w-full h-full object-cover" /> : <Icon size={19} />}
        </span>
    );
};
