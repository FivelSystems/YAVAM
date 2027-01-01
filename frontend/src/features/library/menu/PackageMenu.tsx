import { Fragment } from 'react';
import clsx from 'clsx';
import { AnchoredMenu, MenuDivider, MenuItem } from '../../../components/ui/AnchoredMenu';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { RatingFavoriteControl } from '../../../components/ui/RatingFavoriteControl';
import { useActionContext } from '../../../context/ActionContext';
import { useSelectionContext } from '../../../context/SelectionContext';
import { useLiveRatingFavorite } from '../../../hooks/useLiveRatingFavorite';
import { NamePrivacy, shownName } from '../../../utils/shownName';
import { PackageMenuItem, useMenuTargets, usePackageMenuItems } from './usePackageMenuItems';

const TONES: Record<NonNullable<PackageMenuItem['tone']>, string> = { go: 'text-go', duplicate: 'text-duplicate', warning: 'text-warning', danger: '' };
const iconTone = ({ tone }: PackageMenuItem) => (tone ? TONES[tone] : 'text-soft');

/** What can be done with a package or the selection: a menu where it was clicked, a sheet on phones. */
export const PackageMenu = ({ privacy }: { privacy: NamePrivacy }) => {
    const { contextMenu, setContextMenu } = useSelectionContext();
    const { setPackageRating, setPackageFavorite } = useActionContext();
    const { open: isOpen, pkg, mode, x, y } = contextMenu;
    const targets = useMenuTargets(isOpen ? pkg : null);
    const groups = usePackageMenuItems(targets);
    const { rating, isFavorite, rate, toggleFavorite } = useLiveRatingFavorite(pkg, setPackageRating, setPackageFavorite);

    const close = () => setContextMenu({ ...contextMenu, open: false });
    const title = targets.length > 1 ? `${targets.length.toLocaleString()} packages selected` : pkg ? shownName(pkg, privacy) : '';
    const ratingControl = targets.length === 1 && <RatingFavoriteControl rating={rating} isFavorite={isFavorite} onRate={rate} onToggleFavorite={toggleFavorite} size={mode === 'sheet' ? 22 : 18} />;

    if (isOpen && pkg && mode === 'anchored') {
        return (
            <AnchoredMenu anchor={{ x, y }} onClose={close} ariaLabel={`Actions for ${title}`} className="w-[300px]">
                <div className="px-3 pt-1.5 font-display text-base font-medium text-content text-center truncate">{title}</div>
                {ratingControl && <div className="flex justify-center px-3 py-1">{ratingControl}</div>}
                {groups.map(group => (
                    <Fragment key={group[0].key}>
                        <MenuDivider />
                        {group.map(item => (
                            <MenuItem key={item.key} tone={item.tone === 'danger' ? 'danger' : 'default'} icon={<item.Icon size={16} className={iconTone(item)} />} onSelect={item.run}>
                                <span className="flex-1 min-w-0">{item.label}</span>
                                {item.shortcut && <kbd className="shrink-0 font-sans text-xs font-medium text-muted">{item.shortcut}</kbd>}
                            </MenuItem>
                        ))}
                    </Fragment>
                ))}
            </AnchoredMenu>
        );
    }

    return (
        <BottomSheet isOpen={isOpen && mode === 'sheet' && pkg !== null} title={title} onClose={close}>
            {ratingControl && <div className="px-4 pb-2 flex justify-center shrink-0">{ratingControl}</div>}
            <div className="px-3 pb-3 overflow-y-auto custom-scrollbar">
                {groups.flat().map(item => (
                    <button
                        key={item.key}
                        onClick={() => { close(); item.run(); }}
                        className={clsx('w-full flex items-center gap-3 px-4 min-h-[48px] rounded-lg text-left', item.tone === 'danger' ? 'text-danger hover:bg-danger/10' : 'text-content hover:bg-content/10')}
                    >
                        <item.Icon size={18} className={clsx('shrink-0', iconTone(item))} />
                        <span className="text-[15px] font-semibold">{item.label}</span>
                    </button>
                ))}
            </div>
        </BottomSheet>
    );
};
