import { memo, useEffect, useRef } from 'react';
import clsx from 'clsx';
import { useInViewport } from '../../hooks/useInViewport';
import { useLongPress } from '../../hooks/useLongPress';
import { useScanReveal } from '../../hooks/useScanReveal';
import { VarPackage } from '../../types';
import { CardHandlers, CardPrivacy } from './components/card/cardTypes';
import { GridCard } from './components/card/GridCard';
import { ListCard } from './components/card/ListCard';
import { useCardThumbnail } from './components/card/useCardThumbnail';
import PackageSkeleton from './components/PackageSkeleton';
import { getCardState, isPendingCardState } from './utils';

interface PackageCardProps extends CardHandlers, Partial<CardPrivacy> {
    pkg: VarPackage;
    onSelect: (pkg: VarPackage, e?: React.MouseEvent) => void;
    isSelected?: boolean;
    /** The package the details and the next range selection refer to. */
    isAnchor?: boolean;
    /** Several packages are being picked, so being selected no longer means being open. */
    isSelecting?: boolean;
    viewMode?: 'grid' | 'list';
    isHighlighted?: boolean;
    /** Changes with every request to highlight the card, which starts the animation again. */
    startAnimationTs?: number;
    isScanActive?: boolean;
}

/** One package of the grid or list, from the moment its file is found. */
const PackageCard = memo(({
    pkg, onSelect, isSelected = false, isAnchor = false, isSelecting = false, viewMode = 'grid',
    censorThumbnails = false, blurAmount = 10, hidePackageNames = false, hideCreatorNames = false,
    isHighlighted = false, startAnimationTs, isScanActive = false, ...handlers
}: PackageCardProps) => {
    const cardRef = useRef<HTMLDivElement>(null);
    const { consumeLongPress, ...longPressHandlers } = useLongPress(() => handlers.onOpenActionSheet(pkg));
    const cardState = getCardState(pkg);
    const isListed = cardState === 'listed';
    const isPending = isPendingCardState(cardState);
    const isShimmerVisible = useInViewport(cardRef, isScanActive && isPending);
    const revealClassName = useScanReveal(isPending, isScanActive);
    const source = useCardThumbnail(pkg, cardRef, isListed);

    useEffect(() => {
        if (isAnchor) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [isAnchor]);

    const handleClick = (e: React.MouseEvent) => {
        // The long press already opened the action sheet, and its release also counts as a click.
        if (consumeLongPress()) return;

        const isStillBeingRead = isListed || cardState === 'identified';
        if (isStillBeingRead && window.go) window.go.main.App.PrioritizePackage(pkg.filePath).catch(() => {});
        onSelect(pkg, e);
    };

    const Body = viewMode === 'list' ? ListCard : GridCard;

    return (
        <div
            key={startAnimationTs}
            id={`package-${pkg.filePath}`}
            ref={cardRef}
            onClick={handleClick}
            onContextMenu={e => handlers.onContextMenu(e, pkg)}
            title={hidePackageNames || hideCreatorNames ? undefined : pkg.fileName}
            className={clsx('group relative min-w-0 cursor-pointer', revealClassName)}
            {...longPressHandlers}
        >
            {isListed ? (
                <PackageSkeleton
                    pkg={pkg}
                    viewMode={viewMode}
                    hidePackageNames={hidePackageNames}
                    hideCreatorNames={hideCreatorNames}
                    shimmering={isShimmerVisible}
                    isOutlined={isAnchor || isSelected || isHighlighted}
                />
            ) : (
                <Body
                    pkg={pkg}
                    source={source}
                    revealClassName={revealClassName}
                    isOpen={isAnchor}
                    isChecked={isSelected && isSelecting}
                    isSelecting={isSelecting}
                    isHighlighted={isHighlighted}
                    censorThumbnails={censorThumbnails}
                    blurAmount={blurAmount}
                    hidePackageNames={hidePackageNames}
                    hideCreatorNames={hideCreatorNames}
                    {...handlers}
                />
            )}
        </div>
    );
});

PackageCard.displayName = 'PackageCard';
export default PackageCard;
