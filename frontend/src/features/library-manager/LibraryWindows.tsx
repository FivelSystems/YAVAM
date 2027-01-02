import { isHost } from '../../services/host';
import { AddLibraryDialog, DuplicateLibraryDialog, MoveLibraryDialog, RemoveLibraryDialog, ZipLibraryDialog } from './dialogs/FolderDialogs';
import { LibraryPasswordDialog, UnlockLibraryDialog } from './dialogs/LockDialogs';
import { LibraryManager } from './LibraryManager';
import { useLibraryWindow } from './LibraryWindowContext';

/** The one window about libraries that is open, if any. */
export const LibraryWindows = () => {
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
        case 'duplicate': return <DuplicateLibraryDialog path={path} />;
        case 'zip': return <ZipLibraryDialog path={path} />;
        case 'remove': return <RemoveLibraryDialog path={path} />;
    }
};
