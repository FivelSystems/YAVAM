import { Archive, CheckSquare, ClipboardCopy, Copy, Download, FolderInput, FolderOpen, Layers, Moon, PocketKnife, Power, Scissors, Sparkles, Trash2, Unplug } from 'lucide-react';
import { ActionMenuItem } from '../../../components/ui/ActionMenu';
import { useActionContext } from '../../../context/ActionContext';
import { useLibraryContext } from '../../../context/LibraryContext';
import { usePackageContext } from '../../../context/PackageContext';
import { useScreenContext } from '../../../context/ScreenContext';
import { useSelectionContext } from '../../../context/SelectionContext';
import { useLibraryAccess } from '../../../hooks/useLibraryAccess';
import { isHost } from '../../../services/host';
import { VarPackage } from '../../../types';
import { findIdenticalCopies, isInLibraryRoot } from '../../../utils/packageCopies';
import { useDiscover } from '../../discover/DiscoverContext';
import { usePocket } from '../../pocket/PocketContext';

const only = (isShown: boolean, item: ActionMenuItem) => (isShown ? [item] : []);

/** The package the menu was opened on, or in the grid the whole selection when it is part of one. */
export const useMenuTargets = (pkg: VarPackage | null): VarPackage[] => {
    const { packages } = usePackageContext();
    const { selectedIds } = useSelectionContext();
    const { screen } = useScreenContext();
    if (!pkg) return [];
    return screen === 'library' && selectedIds.size > 1 && selectedIds.has(pkg.filePath) ? packages.filter(({ filePath }) => selectedIds.has(filePath)) : [pkg];
};

/**
 * Everything that can be done with packages, in groups, for the right-click menu and the sheet on phones.
 * What this device may not do is left out. Names that end in dots open a window first.
 */
export const usePackageMenuItems = (targets: VarPackage[]): ActionMenuItem[][] => {
    const { packages } = usePackageContext();
    const { libraries, libraryOf } = useLibraryContext();
    const { isSelecting, toggleSelected } = useSelectionContext();
    const { screen } = useScreenContext();
    const { handleOpenFolder, handleCopyPath, handleCopyFiles, handleCutFile } = useActionContext();
    const { addToPocket, dropFromPocket, isInPocket, act } = usePocket();
    const { findMissingFor } = useDiscover();
    const access = useLibraryAccess();
    if (targets.length === 0) return [];

    const [pkg] = targets;
    const isSingle = targets.length === 1;
    const count = isSingle ? '' : ` ${targets.length.toLocaleString()}`;
    const library = libraryOf(pkg.filePath);
    const canEdit = targets.some(({ filePath }) => access.canEdit(libraryOf(filePath)));
    const canDownload = targets.some(({ filePath }) => access.canDownload(libraryOf(filePath)));
    const canInstall = canDownload && libraries.some(path => path !== library && access.canEdit(path));
    const disabled = targets.filter(({ isEnabled, isCorrupt }) => !isEnabled && !isCorrupt);
    const enabled = targets.filter(({ isEnabled, isCorrupt }) => isEnabled && !isCorrupt);
    const isPocketed = targets.every(isInPocket);

    const copies = isSingle && canEdit && pkg.isExactDuplicate ? findIdenticalCopies(pkg, packages).filter(copy => libraryOf(copy.filePath) === library) : [];
    const mainCopy = isInLibraryRoot(pkg.filePath, library) ? undefined : copies.find(copy => isInLibraryRoot(copy.filePath, library));

    return [
        [
            ...only((canEdit || canDownload) && !isPocketed, { key: 'pocket-add', Icon: PocketKnife, label: `Add${count} to pocket`, shortcut: 'A', run: () => addToPocket(targets) }),
            ...only(isPocketed, { key: 'pocket-remove', Icon: PocketKnife, label: `Take${count} out of the pocket`, shortcut: 'Shift+A', run: () => dropFromPocket(targets.map(({ filePath }) => filePath)) }),
            ...only(screen === 'library' && isSingle && !isSelecting, { key: 'select', Icon: CheckSquare, label: 'Select', run: () => toggleSelected(pkg) }),
        ],
        [
            ...only(canEdit && disabled.length > 0, { key: 'enable', Icon: Power, tone: 'go', label: `Enable${isSingle ? '' : ` ${disabled.length.toLocaleString()}`}…`, shortcut: isSingle ? 'T' : undefined, run: () => act('enable', disabled) }),
            ...only(canEdit && enabled.length > 0, { key: 'disable', Icon: Moon, label: `Disable${isSingle ? '' : ` ${enabled.length.toLocaleString()}`}…`, shortcut: isSingle ? 'T' : undefined, run: () => act('disable', enabled) }),
            ...only(isSingle && canEdit && Boolean(pkg.missingDeps?.length), { key: 'find-missing', Icon: Unplug, label: 'Find missing dependencies…', run: () => findMissingFor(pkg) }),
            ...only(canInstall, { key: 'install', Icon: FolderInput, label: 'Install to other libraries…', shortcut: 'I', run: () => act('install', targets) }),
            ...only(canDownload, { key: 'download', Icon: isHost() ? Archive : Download, label: isHost() ? 'Save as ZIP…' : 'Download…', run: () => act('download', targets) }),
        ],
        [
            ...only(copies.length > 0, { key: 'keep-this', Icon: Layers, tone: 'duplicate', label: 'Keep only this copy…', run: () => act('delete', copies) }),
            ...only(Boolean(mainCopy), { key: 'keep-main', Icon: Layers, tone: 'duplicate', label: 'Keep only the copy in the main folder…', run: () => act('delete', [pkg, ...copies.filter(copy => copy !== mainCopy)]) }),
            ...only(isSingle && canEdit && pkg.isDuplicate && !pkg.isExactDuplicate, { key: 'remove-old', Icon: Sparkles, tone: 'warning', label: 'Remove old version…', run: () => act('delete', [pkg]) }),
        ],
        [
            ...only(isHost() && isSingle, { key: 'open-folder', Icon: FolderOpen, label: 'Open folder', run: () => void handleOpenFolder(pkg) }),
            ...only(isSingle, { key: 'copy-path', Icon: ClipboardCopy, label: 'Copy path', run: () => void handleCopyPath(pkg) }),
            ...only(isHost(), { key: 'copy-file', Icon: Copy, label: isSingle ? 'Copy file' : `Copy${count} files`, shortcut: 'Ctrl+C', run: () => void handleCopyFiles(targets) }),
            ...only(isHost() && isSingle, { key: 'cut-file', Icon: Scissors, label: 'Cut file', run: () => void handleCutFile(pkg) }),
        ],
        [
            ...only(canEdit, { key: 'delete', Icon: Trash2, tone: 'danger', label: `Delete${count}…`, shortcut: 'Del', run: () => act('delete', targets) }),
            ...only(canEdit, { key: 'delete-all', Icon: Trash2, tone: 'danger', label: 'Delete with dependencies…', shortcut: 'Shift+I', run: () => act('delete', targets, { includesDependencies: true }) }),
        ],
    ].filter(group => group.length > 0);
};
