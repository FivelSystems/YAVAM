import { useRef } from 'react';
import clsx from 'clsx';
import { ExternalLink, FolderInput, MoreHorizontal, MoreVertical, PocketKnife } from 'lucide-react';
import { useKeepInView } from '../../../hooks/useKeepInView';
import { useLongPress } from '../../../hooks/useLongPress';
import { OnlineListing, openWebPage } from '../../../services/discover';
import { formatBytes } from '../../../utils/format';
import { CardCaption } from '../../library/components/card/CardCaption';
import { PocketMark, QUICK_ACTIONS_CLASS, QuickButton } from '../../library/components/card/CardQuickActions';
import { MENU_BUTTON_IN_ROW, MENU_BUTTON_ON_CARD, pictureShape, POCKET_MARK_ON_CARD, STICKER_IN_ROW, STICKER_ON_CARD, STICKER_SHAPE } from '../../library/components/card/cardShape';
import { CardTick } from '../../library/components/card/CardTick';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { LIST_PICTURE_CLASS, LIST_ROW_CLASS } from '../../library/components/card/listRow';
import { offerKey } from '../../pocket/pocketContent';
import { captionOf, ListingMark, markOf } from '../describeListing';
import { ListingActions } from '../useListingActions';
import { OnlinePicture } from './OnlinePicture';

const HIDDEN_TEXT = 'opacity-0 select-none';

const MarkSticker = ({ mark, className }: { mark: ListingMark | null; className: string }) =>
    mark && <span className={clsx(STICKER_SHAPE, mark.className, className)}><mark.Icon size={13} />{mark.label}</span>;

interface OnlineCardProps {
    listing: OnlineListing;
    viewMode: 'grid' | 'list';
    privacy: CardPrivacy;
    isOpen: boolean;
    isChecked: boolean;
    /** Several packages are being picked. */
    isSelecting: boolean;
    isDownloading: boolean;
    actions: ListingActions;
    onClick: (e: React.MouseEvent) => void;
    onToggleSelected: () => void;
    /** Null opens it as a sheet. */
    onShowMenu: (anchor: { x: number; y: number } | null) => void;
}

/** One online package, drawn like one in the library. */
export const OnlineCard = ({ listing, viewMode, privacy, isOpen, isChecked, isSelecting, isDownloading, actions, onClick, onToggleSelected, onShowMenu }: OnlineCardProps) => {
    const cardRef = useRef<HTMLDivElement>(null);
    useKeepInView(cardRef, isOpen);
    const { consumeLongPress, ...longPress } = useLongPress(() => onShowMenu(null));
    const mark = markOf(listing, isDownloading);
    const caption = captionOf(listing);
    const pocketItem = { filePath: offerKey(listing.id) };
    const isPocketed = actions.isPocketed(listing);

    const tick = (className: string) => <CardTick isChecked={isChecked} isSelecting={isSelecting} onToggle={onToggleSelected} className={clsx(className, !isSelecting && 'max-md:hidden')} />;
    const menuButton = (className: string) => (
        <button aria-label="Package actions" title="Package actions" onClick={e => { e.stopPropagation(); onShowMenu(null); }} className={className}><MoreVertical size={15} /></button>
    );

    return (
        <div
            id={`online-${listing.id}`}
            ref={cardRef}
            className="group relative min-w-0 cursor-pointer"
            title={privacy.hidePackageNames || privacy.hideCreatorNames ? undefined : listing.tagLine || listing.title}
            onClick={e => { if (!consumeLongPress()) onClick(e); }}
            onContextMenu={e => { e.preventDefault(); onShowMenu({ x: e.clientX, y: e.clientY }); }}
            {...longPress}
        >
            {viewMode === 'grid' ? (
                <>
                    <div className={pictureShape({ isOpen, isChecked })}>
                        <OnlinePicture source={listing.imageUrl} privacy={privacy} className="absolute inset-0 rounded-[inherit]" iconSize={30} />
                        <span className="absolute inset-0 rounded-[inherit] pointer-events-none bg-sheen" />
                        {tick('absolute z-10 top-2.5 left-2.5')}
                        {menuButton(MENU_BUTTON_ON_CARD)}
                        <MarkSticker mark={mark} className={STICKER_ON_CARD} />
                        <PocketMark pkg={pocketItem} className={POCKET_MARK_ON_CARD} />
                        {!isSelecting && <div className={QUICK_ACTIONS_CLASS}>
                            {actions.canPocket(listing) && (
                                <QuickButton label={isPocketed ? 'Take out of the pocket' : 'Add to pocket'} isPressed={isPocketed} Icon={PocketKnife} onClick={() => actions.togglePocket(listing)} className={isPocketed ? 'text-accent-text' : undefined} />
                            )}
                            {actions.canInstallThis(listing) && !isDownloading && <QuickButton label="Install" Icon={FolderInput} onClick={() => actions.install([listing])} />}
                            <QuickButton label="Open its page on the VaM Hub" Icon={ExternalLink} onClick={() => openWebPage(listing.pageUrl)} />
                            <QuickButton label="More actions" Icon={MoreHorizontal} onClick={e => onShowMenu({ x: e.clientX, y: e.clientY })} />
                        </div>}
                    </div>
                    <CardCaption pkg={caption} hidePackageNames={privacy.hidePackageNames} hideCreatorNames={privacy.hideCreatorNames} />
                </>
            ) : (
                <div className={clsx(LIST_ROW_CLASS, isChecked || isOpen ? 'bg-accent/20' : 'hover:bg-content/5', isOpen && !isChecked && 'outline outline-2 -outline-offset-2 outline-content/70')}>
                    {tick('')}
                    <OnlinePicture source={listing.imageUrl} privacy={privacy} className={clsx(LIST_PICTURE_CLASS, 'shadow-picture')} iconSize={18} />
                    <div className="flex-1 min-w-0">
                        <h3 className={clsx('truncate text-[15px] leading-5 font-medium text-content', privacy.hidePackageNames && HIDDEN_TEXT)}>{listing.title}</h3>
                        <div className="flex items-center text-[13px] leading-[18px] text-soft">
                            <span className={clsx('min-w-0 truncate', privacy.hideCreatorNames && HIDDEN_TEXT)}>{listing.creator}</span>
                            <span className="shrink-0 whitespace-pre">{[caption.meta.version && ` · v${caption.meta.version}`, listing.size > 0 && ` · ${formatBytes(listing.size)}`].filter(Boolean).join('')}</span>
                        </div>
                    </div>
                    <PocketMark pkg={pocketItem} className="shrink-0" />
                    <MarkSticker mark={mark} className={STICKER_IN_ROW} />
                    {menuButton(MENU_BUTTON_IN_ROW)}
                </div>
            )}
        </div>
    );
};
