import { useActionContext } from '../../../context/ActionContext';
import { useLibraryContext } from '../../../context/LibraryContext';
import { usePackageContext } from '../../../context/PackageContext';
import { useLibraryKeybind } from '../../../context/ScreenContext';
import { useSelectionContext } from '../../../context/SelectionContext';
import { useLibraryAccess } from '../../../hooks/useLibraryAccess';
import { isHost } from '../../../services/host';
import { VarPackage } from '../../../types';
import { usePocket } from '../../pocket/PocketContext';

/** Keys that act on the selected packages of the grid. Each one opens the window that asks before anything changes. */
export const usePackageShortcuts = () => {
    const { packages } = usePackageContext();
    const { selectedIds, selectedPackage } = useSelectionContext();
    const { libraryOf } = useLibraryContext();
    const { handleCopyFiles } = useActionContext();
    const { act, addToPocket, dropFromPocket } = usePocket();
    const { canEdit, canDownload } = useLibraryAccess();

    const useTargets = (key: string, permission: (library: string) => boolean, run: (targets: VarPackage[]) => void) =>
        useLibraryKeybind(key, event => {
            const selected = packages.filter(({ filePath }) => selectedIds.has(filePath));
            const targets = selected.length > 0 ? selected : selectedPackage ? [selectedPackage] : [];
            if (!targets.some(({ filePath }) => permission(libraryOf(filePath)))) return;
            event.preventDefault();
            run(targets);
        }, [packages, selectedIds, selectedPackage, permission, libraryOf, run]);

    useTargets('pocket_add', library => canEdit(library) || canDownload(library), addToPocket);
    useTargets('pocket_remove', () => true, targets => dropFromPocket(targets.map(({ filePath }) => filePath)));
    useTargets('toggle_selected', canEdit, targets => act(targets.some(({ isEnabled, isCorrupt }) => !isEnabled && !isCorrupt) ? 'enable' : 'disable', targets));
    useTargets('install_selected', canDownload, targets => act('install', targets));
    useTargets('delete_selected', canEdit, targets => act('delete', targets));
    useTargets('delete_with_dependencies', canEdit, targets => act('delete', targets, { includesDependencies: true }));
    useTargets('copy_file_to_clipboard', isHost, targets => void handleCopyFiles(targets));
};
