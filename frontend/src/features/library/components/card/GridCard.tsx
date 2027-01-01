import clsx from 'clsx';
import { MoreVertical } from 'lucide-react';
import { CardCaption } from './CardCaption';
import { CardPicture } from './CardPicture';
import { CardQuickActions, PocketMark } from './CardQuickActions';
import { CardSticker } from './CardSticker';
import { CardTick } from './CardTick';
import { CardBodyProps } from './cardTypes';
import { RatingBadge } from './RatingBadge';

/** A square picture with its name below it. */
export const GridCard = ({ pkg, source, revealClassName, isOpen, isChecked, isSelecting, isHighlighted, onToggleSelected, onOpenActionSheet, ...rest }: CardBodyProps) => (
    <>
        <div
            className={clsx(
                'relative aspect-square rounded-pill bg-raised shadow-picture transition duration-300 ease-spring',
                isChecked ? 'outline outline-4 outline-accent scale-[.94]'
                    : isOpen ? 'outline outline-4 outline-content'
                    : 'group-hover:shadow-picture-lifted playful:group-hover:-translate-y-1 playful:group-hover:-rotate-[.7deg] playful:group-hover:scale-[1.015]',
                isHighlighted && 'animate-locate',
            )}
        >
            <div className={clsx('absolute inset-0 rounded-[inherit] overflow-hidden', !pkg.isEnabled && 'saturate-[.35] brightness-[.55]')}>
                <CardPicture pkg={pkg} source={source} censorThumbnails={rest.censorThumbnails} blurAmount={rest.blurAmount} revealClassName={revealClassName} />
            </div>
            <span className={clsx('absolute inset-0 rounded-[inherit] pointer-events-none bg-sheen', isChecked && 'bg-accent/20')} />
            {onToggleSelected && (
                <CardTick pkg={pkg} isChecked={isChecked} isSelecting={isSelecting} onToggleSelected={onToggleSelected} className={clsx('absolute z-10 top-2.5 left-2.5', !isSelecting && 'max-md:hidden')} />
            )}
            <button
                onClick={e => { e.stopPropagation(); onOpenActionSheet(pkg); }}
                title="Package actions"
                className="md:[@media(hover:hover)]:hidden absolute z-10 top-2 right-2 p-1.5 rounded-full bg-surface/80 text-content"
            >
                <MoreVertical size={14} />
            </button>
            <CardSticker
                pkg={pkg}
                className="absolute z-10 h-[26px] px-2.5 text-[12.5px] border-[2.5px] rotate-[4deg] max-md:left-2 max-md:bottom-2 md:-top-[7px] md:-right-[5px] playful:group-hover:-rotate-3 playful:group-hover:scale-105"
            />
            <PocketMark pkg={pkg} className="absolute z-10 bottom-2.5 right-2.5 pointer-events-none md:[@media(hover:hover)]:group-hover:hidden" />
            {!isSelecting && <CardQuickActions pkg={pkg} {...rest} />}
        </div>
        <CardCaption pkg={pkg} hidePackageNames={rest.hidePackageNames} hideCreatorNames={rest.hideCreatorNames}>
            <RatingBadge pkg={pkg} onRate={rest.onRate} onToggleFavorite={rest.onToggleFavorite} />
        </CardCaption>
    </>
);
