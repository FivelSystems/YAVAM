import { HTMLAttributes } from 'react';
import { useLongPress } from '../../../hooks/useLongPress';
import { VarPackage } from '../../../types';

export type ShowPackageMenu = (pkg: VarPackage, position: { x: number; y: number }) => void;

interface MenuAreaProps extends HTMLAttributes<HTMLDivElement> {
    pkg: VarPackage;
    onShowMenu: ShowPackageMenu;
}

/** Opens the menu of a package on right-click and on a long press. */
export const MenuArea = ({ pkg, onShowMenu, ...rest }: MenuAreaProps) => {
    const { consumeLongPress, ...longPress } = useLongPress(() => onShowMenu(pkg, { x: 0, y: 0 }));
    return (
        <div
            onContextMenu={e => { e.preventDefault(); onShowMenu(pkg, { x: e.clientX, y: e.clientY }); }}
            // Letting go after a long press also counts as a click, which would tick the package.
            onClickCapture={e => { if (consumeLongPress()) e.stopPropagation(); }}
            {...longPress}
            {...rest}
        />
    );
};
