import { useMemo } from 'react';
import clsx from 'clsx';
import { Box } from 'lucide-react';
import { PlannedPackage } from '../../../services/actions';
import { VarPackage } from '../../../types';
import { PackageThumbnail } from '../../library/components/PackageThumbnail';
import { OnlinePicture } from '../../discover/components/OnlinePicture';
import { CardPrivacy } from '../../library/components/card/cardTypes';

type Pictured = Pick<PlannedPackage, 'filePath'> & Partial<Pick<PlannedPackage, 'isCorrupt' | 'online'>>;

/** The picture of a package in a plan, from its file or from where it can be downloaded. */
export const PlanPicture = ({ pkg, privacy, className, iconSize = 24 }: { pkg: Pictured; privacy: CardPrivacy; className?: string; iconSize?: number }) => {
    const { filePath, isCorrupt = false } = pkg;
    const file = useMemo(() => ({ filePath, hasThumbnail: Boolean(filePath) && !isCorrupt }) as VarPackage, [filePath, isCorrupt]);
    if (pkg.online?.imageUrl) {
        return <OnlinePicture source={pkg.online.imageUrl} privacy={privacy} className={className} iconSize={iconSize} />;
    }
    return <PackageThumbnail pkg={file} privacy={privacy} className={clsx(isCorrupt && 'bg-hatch', className)} fallback={<Box size={iconSize} className="opacity-50" />} />;
};
