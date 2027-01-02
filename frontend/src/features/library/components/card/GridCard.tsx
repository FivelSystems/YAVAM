import clsx from 'clsx';
import { MoreVertical } from 'lucide-react';
import { CardCaption } from './CardCaption';
import { CardPicture } from './CardPicture';
import { CardQuickActions, PocketMark } from './CardQuickActions';
import { MENU_BUTTON_ON_CARD, pictureShape, POCKET_MARK_ON_CARD, STICKER_ON_CARD } from './cardShape';
import { CardSticker } from './CardSticker';
import { CardTick } from './CardTick';
import { CardBodyProps } from './cardTypes';
import { RatingBadge } from './RatingBadge';
import { TakenDownMark } from './TakenDownMark';

/** A square picture with its name below it. */
export const GridCard = ({ pkg, source, revealClassName, isOpen, isChecked, isSelecting, isHighlighted, onToggleSelected, onOpenActionSheet, ...rest }: CardBodyProps) => (
    <>
        <div
            className={clsx(pictureShape({ isOpen, isChecked }), isHighlighted && 'animate-locate')}
        >
            <div className={clsx('absolute inset-0 rounded-[inherit] overflow-hidden', !pkg.isEnabled && 'saturate-[.35] brightness-[.55]')}>
                <CardPicture pkg={pkg} source={source} censorThumbnails={rest.censorThumbnails} blurAmount={rest.blurAmount} revealClassName={revealClassName} />
            </div>
            <span className={clsx('absolute inset-0 rounded-[inherit] pointer-events-none bg-sheen', isChecked && 'bg-accent/20')} />
            {onToggleSelected && (
                <CardTick isChecked={isChecked} isSelecting={isSelecting} onToggle={() => onToggleSelected(pkg)} className={clsx('absolute z-10 top-2.5 left-2.5', !isSelecting && 'max-md:hidden')} />
            )}
            <button
                onClick={e => { e.stopPropagation(); onOpenActionSheet(pkg); }}
                title="Package actions"
                className={MENU_BUTTON_ON_CARD}
            >
                <MoreVertical size={14} />
            </button>
            <CardSticker pkg={pkg} className={STICKER_ON_CARD} />
            <PocketMark pkg={pkg} className={POCKET_MARK_ON_CARD} />
            {!isSelecting && <CardQuickActions pkg={pkg} {...rest} />}
        </div>
        <CardCaption pkg={pkg} hidePackageNames={rest.hidePackageNames} hideCreatorNames={rest.hideCreatorNames}>
            <TakenDownMark pkg={pkg} />
            <RatingBadge pkg={pkg} onRate={rest.onRate} onToggleFavorite={rest.onToggleFavorite} />
        </CardCaption>
    </>
);
