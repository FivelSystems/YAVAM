import clsx from 'clsx';
import { AlertTriangle, Box } from 'lucide-react';
import { VarPackage } from '../../../../types';
import { getBlurStyle } from '../../utils';

interface CardPictureProps {
    pkg: VarPackage;
    /** Undefined while it loads, null if there is none. */
    source?: string | null;
    censorThumbnails: boolean;
    blurAmount: number;
    revealClassName?: string;
    iconSize?: number;
}

/** The image of a package, or a pattern in its place. Fills its container. */
export const CardPicture = ({ pkg, source, censorThumbnails, blurAmount, revealClassName, iconSize = 30 }: CardPictureProps) => {
    if (pkg.isCorrupt) {
        return <span className="w-full h-full grid place-items-center bg-hatch text-danger"><AlertTriangle size={iconSize} /></span>;
    }
    const hasNone = !pkg.hasThumbnail || source === null;
    if (hasNone || !source) {
        return <span className={clsx('w-full h-full grid place-items-center text-muted', hasNone ? 'bg-hatch' : 'bg-raised')}>{hasNone && <Box size={iconSize} className="opacity-60" />}</span>;
    }
    return (
        <img
            src={source}
            alt={pkg.fileName}
            loading="lazy"
            draggable={false}
            // Scaled up while blurred, which hides the faded edges of the blur.
            className={clsx('w-full h-full object-cover', censorThumbnails && 'scale-125', revealClassName)}
            style={getBlurStyle(censorThumbnails, blurAmount)}
        />
    );
};
