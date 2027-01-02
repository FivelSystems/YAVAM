import clsx from 'clsx';
import { CheckCircle2, MoreVertical } from 'lucide-react';
import { formatBytes } from '../../../../utils/format';
import { packageProblem } from '../../details/packageProblem';
import { CardPicture } from './CardPicture';
import { PocketMark } from './CardQuickActions';
import { CardSticker } from './CardSticker';
import { CardTick } from './CardTick';
import { CardBodyProps } from './cardTypes';
import { LIST_PICTURE_CLASS, LIST_ROW_CLASS } from './listRow';
import { RatingBadge } from './RatingBadge';

const HIDDEN_TEXT = 'opacity-0 select-none';

/** One line with a small picture, the name over its creator, and what needs attention at the end. */
export const ListCard = ({ pkg, source, revealClassName, isOpen, isChecked, isSelecting, isHighlighted, onToggleSelected, onOpenActionSheet, ...rest }: CardBodyProps) => {
    const isHealthy = pkg.isEnabled && !packageProblem(pkg);
    return (
        <div
            className={clsx(
                LIST_ROW_CLASS,
                isChecked || isOpen ? 'bg-accent/20' : 'hover:bg-content/5',
                isOpen && !isChecked && 'outline outline-2 -outline-offset-2 outline-content/70',
                isHighlighted && 'animate-locate',
            )}
        >
            {onToggleSelected && <CardTick pkg={pkg} isChecked={isChecked} isSelecting={isSelecting} onToggleSelected={onToggleSelected} className={clsx(!isSelecting && 'max-md:hidden')} />}
            <div className={clsx(LIST_PICTURE_CLASS, 'shadow-picture', !pkg.isEnabled && 'saturate-[.35] brightness-[.55]')}>
                <CardPicture pkg={pkg} source={source} censorThumbnails={rest.censorThumbnails} blurAmount={rest.blurAmount} revealClassName={revealClassName} iconSize={18} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                    <h3 className={clsx('min-w-0 truncate text-[15px] leading-5 font-medium text-content', rest.hidePackageNames && HIDDEN_TEXT)}>{pkg.meta.packageName || pkg.fileName}</h3>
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
                : <CardSticker pkg={pkg} className="shrink-0 h-6 px-2.5 text-xs border-2 -rotate-[1.5deg]" />}
            <button
                onClick={e => { e.stopPropagation(); onOpenActionSheet(pkg); }}
                title="Package actions"
                className="md:[@media(hover:hover)]:hidden shrink-0 p-2 rounded-full text-soft"
            >
                <MoreVertical size={16} />
            </button>
        </div>
    );
};
