import clsx from 'clsx';
import { Heart, LucideIcon, MoreHorizontal, PocketKnife, Power } from 'lucide-react';
import { useLibraryContext } from '../../../../context/LibraryContext';
import { useLibraryAccess } from '../../../../hooks/useLibraryAccess';
import { VarPackage } from '../../../../types';
import { usePocket } from '../../../pocket/PocketContext';

interface QuickButtonProps {
    label: string;
    Icon: LucideIcon;
    onClick: (e: React.MouseEvent) => void;
    className?: string;
    isPressed?: boolean;
}

export const QUICK_ACTIONS_CLASS = 'hidden md:[@media(hover:hover)]:flex absolute z-10 inset-x-2 bottom-2.5 justify-center gap-1.5';

export const QuickButton = ({ label, Icon, onClick, className, isPressed }: QuickButtonProps) => (
    <button
        aria-label={label}
        aria-pressed={isPressed}
        title={label}
        onClick={e => { e.stopPropagation(); onClick(e); }}
        className={clsx(
            'flex-1 max-w-[38px] aspect-square grid place-items-center rounded-full bg-surface/90 shadow-sticker',
            'opacity-0 translate-y-4 scale-75 transition duration-200 ease-spring',
            'group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 focus-visible:opacity-100 focus-visible:translate-y-0 focus-visible:scale-100',
            'hover:!scale-110',
            className ?? 'text-content',
        )}
    >
        <Icon size={17} />
    </button>
);

export interface QuickActionHandlers {
    onToggleFavorite: (pkg: VarPackage, favorite: boolean) => void;
    onToggleEnabled?: (pkg: VarPackage) => void;
    onContextMenu: (e: React.MouseEvent, pkg: VarPackage) => void;
}

/** The most used actions, shown on the picture while a mouse points at the card. Touch screens open the action sheet instead. */
export const CardQuickActions = ({ pkg, onToggleFavorite, onToggleEnabled, onContextMenu }: { pkg: VarPackage } & QuickActionHandlers) => {
    const { libraryOf } = useLibraryContext();
    const { canEdit, canDownload } = useLibraryAccess();
    const { isInPocket, addToPocket, dropFromPocket } = usePocket();
    const library = libraryOf(pkg.filePath);
    const isPocketed = isInPocket(pkg);
    return (
        <div className={QUICK_ACTIONS_CLASS}>
            <QuickButton
                label="Favourite"
                isPressed={!!pkg.isFavorite}
                Icon={Heart}
                onClick={() => onToggleFavorite(pkg, !pkg.isFavorite)}
                className={pkg.isFavorite ? 'text-heart [&>svg]:fill-current' : undefined}
            />
            {(canEdit(library) || canDownload(library) || isPocketed) && (
                <QuickButton
                    label={isPocketed ? 'Take out of the pocket' : 'Add to pocket'}
                    isPressed={isPocketed}
                    Icon={PocketKnife}
                    onClick={() => (isPocketed ? dropFromPocket([pkg.filePath]) : addToPocket([pkg]))}
                    className={isPocketed ? 'text-accent-text' : undefined}
                />
            )}
            {onToggleEnabled && canEdit(library) && !pkg.isCorrupt && (
                <QuickButton
                    label={pkg.isEnabled ? 'Disable' : 'Enable'}
                    Icon={Power}
                    onClick={() => onToggleEnabled(pkg)}
                    className={pkg.isEnabled ? undefined : 'text-go'}
                />
            )}
            <QuickButton label="More actions" Icon={MoreHorizontal} onClick={e => onContextMenu(e, pkg)} />
        </div>
    );
};

/** Shows that a package waits in the pocket. */
export const PocketMark = ({ pkg, className }: { pkg: Pick<VarPackage, 'filePath'>; className?: string }) => {
    const { isInPocket } = usePocket();
    if (!isInPocket(pkg)) return null;
    return <span role="img" aria-label="In the pocket" title="In the pocket" className={clsx('grid place-items-center w-[26px] h-[26px] rounded-full bg-accent text-accent-ink shadow-sticker playful:animate-pop', className)}><PocketKnife size={14} /></span>;
};
