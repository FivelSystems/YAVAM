import clsx from 'clsx';
import { CheckCircle2, MoreVertical } from 'lucide-react';
import { formatBytes } from '../../../../utils/format';
import { packageProblem } from '../../details/packageProblem';
import { CardPicture } from './CardPicture';
import { PocketMark } from './CardQuickActions';
import { MENU_BUTTON_IN_ROW, STICKER_IN_ROW } from './cardShape';
import { CardSticker } from './CardSticker';
import { CardTick } from './CardTick';
import { CardBodyProps } from './cardTypes';
import { LIST_PICTURE_CLASS, LIST_ROW_CLASS } from './listRow';
import { RatingBadge } from './RatingBadge';
import { TakenDownMark } from './TakenDownMark';

const HIDDEN_TEXT = 'opacity-0 select-none';

/** One line with a small picture, the name over its creator, and what needs attention at the end. */
export const ListCard = ({ pkg, source, revealClassName, isOpen, isChecked, isSelecting, isHighlighted, onToggleSelected, onOpenActionSheet, ...rest }: CardBodyProps) => {
    const isHealthy = pkg.isEnabled && !packageProblem(pkg) && !pkg.takenDown;
    return (
        <div
            className={clsx(
                LIST_ROW_CLASS,
                isChecked || isOpen ? 'bg-accent/20' : 'hover:bg-content/5',
                isOpen && !isChecked && 'outline outline-2 -outline-offset-2 outline-content/70',
                isHighlighted && 'animate-locate',
            )}
        >
            {onToggleSelected && <CardTick isChecked={isChecked} isSelecting={isSelecting} onToggle={() => onToggleSelected(pkg)} className={clsx(!isSelecting && 'max-md:hidden')} />}
            <div className={clsx(LIST_PICTURE_CLASS, 'shadow-picture', !pkg.isEnabled && 'saturate-[.35] brightness-[.55]')}>
                <CardPicture pkg={pkg} source={source} censorThumbnails={rest.censorThumbnails} blurAmount={rest.blurAmount} revealClassName={revealClassName} iconSize={18} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                    <h3 className={clsx('min-w-0 truncate text-[15px] leading-5 font-medium text-content', rest.hidePackageNames && HIDDEN_TEXT)}>{pkg.meta.packageName || pkg.fileName}</h3>
                    <TakenDownMark pkg={pkg} />
                    <RatingBadge pkg={pkg} onRate={rest.onRate} onToggleFavorite={rest.onToggleFavorite} />
                </div>
                <div className="flex items-center text-[13px] leading-[18px] text-soft">
                    <span className={clsx('min-w-0 truncate', rest.hideCreatorNames && HIDDEN_TEXT)}>{pkg.meta.creator || 'Unknown'}</span>
                    <span className="shrink-0 whitespace-pre">{` · v${pkg.meta.version || '1'} · ${formatBytes(pkg.size)}`}</span>
                    {pkg.libraryName && <span className="min-w-0 truncate whitespace-pre text-accent-text">{` · ${pkg.libraryName}`}</span>}
                </div>
            </div>
            <PocketMark pkg={pkg} className="shrink-0" />
            {isHealthy
                ? <CheckCircle2 size={16} aria-label="Healthy" className="shrink-0 text-muted max-md:hidden" />
                : <CardSticker pkg={pkg} className={STICKER_IN_ROW} />}
            <button
                onClick={e => { e.stopPropagation(); onOpenActionSheet(pkg); }}
                title="Package actions"
                className={MENU_BUTTON_IN_ROW}
            >
                <MoreVertical size={16} />
            </button>
        </div>
    );
};
