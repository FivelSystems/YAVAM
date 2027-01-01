import { Archive, Download, FolderInput, Moon, PocketKnife, Power, Sparkles, Trash2 } from 'lucide-react';
import { VarPackage } from '../../types';
import { STATUS_FILTERS } from '../../constants';
import { AnchoredMenu, MenuDivider, MenuItem } from '../../components/ui/AnchoredMenu';
import { useLibraryContext } from '../../context/LibraryContext';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { isHost } from '../../services/host';
import { countOf } from '../../utils/countOf';
import { isPackageInGroup, PackageGroupType } from '../../utils/packageGroup';
import { usePocket } from '../pocket/PocketContext';

interface SidebarGroupMenuProps {
    anchor: { x: number; y: number };
    groupType: PackageGroupType;
    groupKey: string;
    packages: VarPackage[];
    onClose: () => void;
}

/** Bulk actions for a right-clicked creator, type or status in the filter panel. */
export const SidebarGroupMenu = ({ anchor, groupType, groupKey, packages, onClose }: SidebarGroupMenuProps) => {
    const { act, addToPocket } = usePocket();
    const { libraries, libraryOf } = useLibraryContext();
    const access = useLibraryAccess();

    const group = packages.filter(pkg => isPackageInGroup(pkg, groupType, groupKey));
    const editable = group.filter(({ filePath }) => access.canEdit(libraryOf(filePath)));
    const downloadable = group.filter(({ filePath }) => access.canDownload(libraryOf(filePath)));
    const disabled = editable.filter(pkg => !pkg.isEnabled && !pkg.isCorrupt);
    const enabled = editable.filter(pkg => pkg.isEnabled && !pkg.isCorrupt);
    const old = editable.filter(pkg => pkg.isDuplicate && !pkg.isExactDuplicate && !pkg.isCorrupt);
    const corrupt = groupType === 'status' && groupKey === STATUS_FILTERS.CORRUPT ? editable.filter(pkg => pkg.isCorrupt) : [];
    const canInstall = downloadable.length > 0 && libraries.length > 1 && libraries.some(access.canEdit);
    const canActOnAny = editable.length > 0 || downloadable.length > 0;
    const SaveIcon = isHost() ? Archive : Download;

    return (
        <AnchoredMenu anchor={anchor} onClose={onClose} className="w-72" ariaLabel={`Actions for ${groupKey}`}>
            <div className="px-3 pt-1.5 pb-1 text-center">
                <b className="block font-display text-base font-medium text-content truncate">{groupKey}</b>
                <small className="text-xs font-medium text-soft">{countOf(group.length, 'package')}</small>
            </div>
            {canActOnAny && (
                <>
                    <MenuDivider />
                    <MenuItem icon={<PocketKnife size={16} className="text-soft" />} onSelect={() => addToPocket(group)}>Add all to pocket</MenuItem>
                </>
            )}
            {disabled.length > 0 && <MenuItem icon={<Power size={16} className="text-go" />} onSelect={() => act('enable', disabled)}>{`Enable ${disabled.length.toLocaleString()}…`}</MenuItem>}
            {enabled.length > 0 && <MenuItem icon={<Moon size={16} className="text-soft" />} onSelect={() => act('disable', enabled)}>{`Disable ${enabled.length.toLocaleString()}…`}</MenuItem>}
            {downloadable.length > 0 && <MenuItem icon={<SaveIcon size={16} className="text-soft" />} onSelect={() => act('download', downloadable)}>{isHost() ? 'Save all as ZIP…' : 'Download all…'}</MenuItem>}
            {canInstall && <MenuItem icon={<FolderInput size={16} className="text-soft" />} onSelect={() => act('install', downloadable)}>Install all to other libraries…</MenuItem>}
            {old.length > 0 && <MenuItem icon={<Sparkles size={16} className="text-warning" />} onSelect={() => act('delete', old)}>{`Remove ${countOf(old.length, 'old version')}…`}</MenuItem>}
            {corrupt.length > 0 && (
                <>
                    <MenuDivider />
                    <MenuItem tone="danger" icon={<Trash2 size={16} />} onSelect={() => act('delete', corrupt)}>{`Delete ${corrupt.length.toLocaleString()}…`}</MenuItem>
                </>
            )}
        </AnchoredMenu>
    );
};

export default SidebarGroupMenu;
