import { isHost } from '../../services/host';
import { AddLibraryDialog, DuplicateLibraryDialog, MoveLibraryDialog, RemoveLibraryDialog, ZipLibraryDialog } from './dialogs/FolderDialogs';
import { SwitchLibraryDialog } from '../game-folder/SwitchLibraryDialog';
import { RowPrivacy } from '../library/components/RelationRow';
import { UnreadFilesDialog } from '../own-files/UnreadFilesDialog';
import { LibraryPasswordDialog, UnlockLibraryDialog } from './dialogs/LockDialogs';
import { LibraryManager } from './LibraryManager';
import { useLibraryWindow } from './LibraryWindowContext';

/** The one window about libraries that is open, if any. */
export const LibraryWindows = ({ privacy }: { privacy: RowPrivacy }) => {
    const { window: current } = useLibraryWindow();
    if (!current) return null;
    const { name, path } = current;
    if (name === 'libraries') return <LibraryManager isOpen initialPath={path} />;
    if (name === 'unlock') return <UnlockLibraryDialog path={path} />;
    if (!isHost()) return null;
    switch (name) {
        case 'add': return <AddLibraryDialog />;
        case 'password': return <LibraryPasswordDialog path={path} />;
        case 'move': return <MoveLibraryDialog path={path} />;
        case 'switch': return <SwitchLibraryDialog path={path} privacy={privacy} />;
        case 'duplicate': return <DuplicateLibraryDialog path={path} />;
        case 'zip': return <ZipLibraryDialog path={path} />;
        case 'unread-files': return <UnreadFilesDialog privacy={privacy} />;
        case 'remove': return <RemoveLibraryDialog path={path} />;
    }
};
