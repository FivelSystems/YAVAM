import { memo } from 'react';
import clsx from 'clsx';
import { VarPackage } from '../../../types';
import { CardCaption } from './card/CardCaption';
import { LIST_PICTURE_CLASS, LIST_ROW_CLASS } from './card/listRow';

interface PackageSkeletonProps {
    /** Row parsed from the file name. Without it the slot is reserved: an empty, inert shell. */
    pkg?: VarPackage;
    viewMode?: 'grid' | 'list';
    hidePackageNames?: boolean;
    hideCreatorNames?: boolean;
    shimmering?: boolean;
    isOutlined?: boolean;
}

/**
 * Card shell for slots whose package is not identified yet (`reserved` and
 * `listed`). Dimensions match PackageCard so the real card replaces it in place.
 */
const PackageSkeleton = memo(({
    pkg,
    viewMode = 'grid',
    hidePackageNames = false,
    hideCreatorNames = false,
    shimmering = false,
    isOutlined = false,
}: PackageSkeletonProps) => {
    const shimmer = shimmering && 'scan-shimmer';

    if (viewMode === 'list') {
        const hiddenText = 'opacity-0 select-none';
        return (
            <div aria-hidden={!pkg || undefined} className={clsx(LIST_ROW_CLASS, isOutlined && 'bg-accent/20')}>
                <div className={clsx(LIST_PICTURE_CLASS, shimmer)} />
                {pkg && (
                    <div className="flex-1 min-w-0">
                        <h3 className={clsx('truncate text-[15px] leading-5 font-medium text-soft', hidePackageNames && hiddenText)}>{pkg.meta.packageName || pkg.fileName}</h3>
                        <div className="flex gap-1.5 text-[13px] leading-[18px] text-muted">
                            <span className={clsx('min-w-0 truncate', hideCreatorNames && hiddenText)}>{pkg.meta.creator || 'Unknown'}</span>
                            <span className="shrink-0">v{pkg.meta.version || '1'}</span>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div aria-hidden={!pkg || undefined}>
            <div className={clsx('aspect-square rounded-pill overflow-hidden bg-raised', shimmer, isOutlined && 'outline outline-4 outline-accent')} />
            <CardCaption pkg={pkg} hidePackageNames={hidePackageNames} hideCreatorNames={hideCreatorNames} />
        </div>
    );
});

PackageSkeleton.displayName = 'PackageSkeleton';
export default PackageSkeleton;
