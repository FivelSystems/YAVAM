import { useState } from 'react';
import clsx from 'clsx';
import { Box } from 'lucide-react';
import { getBlurStyle } from '../../library/utils';

interface OnlinePictureProps {
    source: string;
    privacy: { censorThumbnails: boolean; blurAmount: number };
    className?: string;
    iconSize?: number;
}

/** A picture from the web, or a pattern in its place. Many packages have none, and addresses can be out of date. */
export const OnlinePicture = ({ source, privacy, className, iconSize = 24 }: OnlinePictureProps) => {
    const [failed, setFailed] = useState('');
    if (!source || failed === source) {
        return <span className={clsx('grid place-items-center overflow-hidden bg-raised bg-hatch text-muted', className)}><Box size={iconSize} className="opacity-50" /></span>;
    }
    return (
        <span className={clsx('block overflow-hidden bg-raised', className)}>
            <img
                src={source}
                alt=""
                loading="lazy"
                draggable={false}
                referrerPolicy="no-referrer"
                onError={() => setFailed(source)}
                style={getBlurStyle(privacy.censorThumbnails, privacy.blurAmount)}
                className={clsx('w-full h-full object-cover', privacy.censorThumbnails && 'scale-125')}
            />
        </span>
    );
};
