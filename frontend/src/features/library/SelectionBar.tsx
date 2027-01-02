import { useMemo } from 'react';
import clsx from 'clsx';
import { Archive, Download, LucideIcon, Moon, MoreHorizontal, PocketKnife, Power, Trash2, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useSelectionContext } from '../../context/SelectionContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { isHost } from '../../services/host';
import { formatBytes } from '../../utils/format';
import { usePocket } from '../pocket/PocketContext';
import { CardPrivacy } from './components/card/cardTypes';
import { PackageThumbnail } from './components/PackageThumbnail';

const FAN_SIZE = 3;

interface BarIconProps {
    label: string;
    Icon: LucideIcon;
    onClick: (e: React.MouseEvent) => void;
    className?: string;
}

const BarIcon = ({ label, Icon, onClick, className }: BarIconProps) => (
    <button aria-label={label} title={label} onClick={onClick} className={clsx('w-10 h-10 shrink-0 grid place-items-center rounded-full hover:bg-content/10', className ?? 'text-soft hover:text-content')}>
        <Icon size={18} />
    </button>
);

/** What can be done with the picked packages. Sits above the page numbers, so it never covers a card. */
export const SelectionBar = ({ privacy }: { privacy: CardPrivacy }) => {
    const { packages } = usePackageContext();
    const { filteredPkgs, itemsPerPage } = useFilterContext();
    const { selectedIds, isSelecting, selectAllPage, clearSelection, setContextMenu } = useSelectionContext();
    const { libraryOf } = useLibraryContext();
    const { canEdit, canDownload } = useLibraryAccess();
    const { act, addToPocket } = usePocket();
    const isPhone = useIsPhone();
    const selected = useMemo(() => (isSelecting ? packages.filter(pkg => selectedIds.has(pkg.filePath)) : []), [packages, selectedIds, isSelecting]);
    if (selected.length === 0) return null;

    const editable = selected.filter(({ filePath }) => canEdit(libraryOf(filePath)));
    const canSave = selected.some(({ filePath }) => canDownload(libraryOf(filePath)));
    const enabled = editable.filter(pkg => pkg.isEnabled && !pkg.isCorrupt);
    const disabled = editable.filter(pkg => !pkg.isEnabled && !pkg.isCorrupt);
    const canSelectMore = selected.length < Math.min(itemsPerPage, filteredPkgs.length);
    const showMenu = (e: React.MouseEvent) => setContextMenu({ open: true, x: e.clientX, y: e.clientY, pkg: selected[0], mode: isPhone ? 'sheet' : 'anchored' });
    const putInPocket = () => {
        addToPocket(selected);
        clearSelection();
    };

    return (
        <div role="toolbar" aria-label="Selected packages" className="mx-auto max-w-full flex items-center gap-2 max-md:gap-1 py-2 pl-4 pr-2.5 rounded-3xl bg-float shadow-floating playful:animate-pop">
            <span aria-hidden="true" className="hidden min-[900px]:flex -space-x-5">
                {selected.slice(-FAN_SIZE).map(pkg => <PackageThumbnail key={pkg.filePath} pkg={pkg} privacy={privacy} className="w-10 h-10 rounded-md border-2 border-edge" />)}
            </span>
            <span className="mr-1 whitespace-nowrap">
                <b className="block font-display text-[15px] leading-5 font-semibold">{selected.length.toLocaleString()}<span className="max-md:hidden"> selected</span></b>
                <small className="block text-xs text-soft">{formatBytes(selected.reduce((sum, pkg) => sum + pkg.size, 0), 1)}</small>
            </span>
            {canSelectMore && <Button variant="ghost" size="sm" onClick={selectAllPage} className="hidden min-[1100px]:inline-flex">Select the page</Button>}
            {(editable.length > 0 || canSave) && <Button aria-label="Add to pocket" title={isPhone ? 'Add to pocket' : undefined} onClick={putInPocket} className="max-md:px-3" icon={<PocketKnife size={17} />}><span className="max-md:hidden">Add to pocket</span></Button>}
            {disabled.length > 0 && (
                <Button variant="secondary" aria-label={`Enable ${disabled.length}…`} onClick={() => act('enable', disabled)} className="text-go max-md:hidden" icon={<Power size={16} />}>
                    <span className="max-[1100px]:hidden">Enable</span> {disabled.length.toLocaleString()}
                </Button>
            )}
            {enabled.length > 0 && (
                <Button variant="secondary" aria-label={`Disable ${enabled.length}…`} onClick={() => act('disable', enabled)} className="max-md:hidden" icon={<Moon size={16} />}>
                    <span className="max-[1100px]:hidden">Disable</span> {enabled.length.toLocaleString()}
                </Button>
            )}
            {canSave && <BarIcon label={isHost() ? 'Save as ZIP…' : 'Download…'} Icon={isHost() ? Archive : Download} onClick={() => act('download', selected)} />}
            <BarIcon label="More actions for the selection" Icon={MoreHorizontal} onClick={showMenu} />
            {editable.length > 0 && <BarIcon label={`Delete ${editable.length}…`} Icon={Trash2} onClick={() => act('delete', editable)} className="text-danger" />}
            <BarIcon label="Clear selection" Icon={X} onClick={clearSelection} />
        </div>
    );
};
