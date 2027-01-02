import { useMemo } from 'react';
import { Archive, Download, Moon, PocketKnife, Power, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useFilterContext } from '../../context/FilterContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useSelectionContext } from '../../context/SelectionContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { isHost } from '../../services/host';
import { usePocket } from '../pocket/PocketContext';
import { CardPrivacy } from './components/card/cardTypes';
import { PackageThumbnail } from './components/PackageThumbnail';
import { BarIcon, FAN_PICTURE, FAN_SIZE, SelectionBarFrame } from './components/SelectionBarFrame';

/** What can be done with the picked packages of the library. */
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
        <SelectionBarFrame
            selected={selected}
            fan={selected.slice(-FAN_SIZE).map(pkg => <PackageThumbnail key={pkg.filePath} pkg={pkg} privacy={privacy} className={FAN_PICTURE} />)}
            onSelectPage={canSelectMore ? selectAllPage : undefined}
            onShowMenu={showMenu}
            onClear={clearSelection}
            trailing={editable.length > 0 && <BarIcon label={`Delete ${editable.length}…`} Icon={Trash2} onClick={() => act('delete', editable)} className="text-danger" />}
        >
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
        </SelectionBarFrame>
    );
};
