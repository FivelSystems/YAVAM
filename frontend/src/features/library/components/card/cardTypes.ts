import { VarPackage } from '../../../../types';
import { QuickActionHandlers } from './CardQuickActions';
import { RatingHandlers } from './RatingBadge';

export interface CardHandlers extends RatingHandlers, QuickActionHandlers {
    /** The only way to a package's actions on a touch screen, together with a long press. */
    onOpenActionSheet: (pkg: VarPackage) => void;
    onToggleSelected?: (pkg: VarPackage) => void;
}

export interface CardPrivacy {
    censorThumbnails: boolean;
    blurAmount: number;
    hidePackageNames: boolean;
    hideCreatorNames: boolean;
}

/** What a grid card and a list row need to draw the same package. */
export interface CardBodyProps extends CardPrivacy, CardHandlers {
    pkg: VarPackage;
    source?: string;
    revealClassName?: string;
    /** Its details are open. */
    isOpen: boolean;
    /** Part of a selection of packages. */
    isChecked: boolean;
    isSelecting: boolean;
    isHighlighted: boolean;
}
