import { ActionMenu } from '../../../components/ui/ActionMenu';
import { RatingFavoriteControl } from '../../../components/ui/RatingFavoriteControl';
import { useActionContext } from '../../../context/ActionContext';
import { useSelectionContext } from '../../../context/SelectionContext';
import { useLiveRatingFavorite } from '../../../hooks/useLiveRatingFavorite';
import { NamePrivacy, shownName } from '../../../utils/shownName';
import { useMenuTargets, usePackageMenuItems } from './usePackageMenuItems';

/** What can be done with a package or the selection. */
export const PackageMenu = ({ privacy }: { privacy: NamePrivacy }) => {
    const { contextMenu, setContextMenu } = useSelectionContext();
    const { setPackageRating, setPackageFavorite } = useActionContext();
    const { open: isOpen, pkg, mode, x, y } = contextMenu;
    const targets = useMenuTargets(isOpen ? pkg : null);
    const groups = usePackageMenuItems(targets);
    const { rating, isFavorite, rate, toggleFavorite } = useLiveRatingFavorite(pkg, setPackageRating, setPackageFavorite);

    return (
        <ActionMenu
            isOpen={isOpen && pkg !== null}
            title={targets.length > 1 ? `${targets.length.toLocaleString()} packages selected` : pkg ? shownName(pkg, privacy) : ''}
            groups={groups}
            anchor={mode === 'anchored' ? { x, y } : null}
            header={targets.length === 1 && <RatingFavoriteControl rating={rating} isFavorite={isFavorite} onRate={rate} onToggleFavorite={toggleFavorite} size={mode === 'sheet' ? 22 : 18} />}
            onClose={() => setContextMenu({ ...contextMenu, open: false })}
        />
    );
};
