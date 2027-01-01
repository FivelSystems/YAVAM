import { ReactNode, useRef } from 'react';
import clsx from 'clsx';
import { Box } from 'lucide-react';
import { VarPackage } from '../../../types';
import { useInViewport } from '../../../hooks/useInViewport';
import { useThumbnail } from '../../../hooks/useThumbnail';
import { getBlurStyle } from '../utils';

interface PackageThumbnailProps {
    pkg?: VarPackage;
    privacy: { censorThumbnails: boolean; blurAmount: number };
    className?: string;
    /** Shown while there is no image. */
    fallback?: ReactNode;
}

/** A package's image, loaded only while it is on screen and blurred in privacy mode. */
export const PackageThumbnail = ({ pkg, privacy, className, fallback = <Box size={16} /> }: PackageThumbnailProps) => {
    const ref = useRef<HTMLSpanElement>(null);
    const isVisible = useInViewport(ref, Boolean(pkg?.hasThumbnail));
    const source = useThumbnail(isVisible && pkg ? pkg : null);
    return (
        <span ref={ref} className={clsx('overflow-hidden bg-gray-950 grid place-items-center text-gray-700', className)}>
            {source ? <img src={source} alt="" style={getBlurStyle(privacy.censorThumbnails, privacy.blurAmount)} className="w-full h-full object-cover" /> : fallback}
        </span>
    );
};
