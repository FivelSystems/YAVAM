import { useState } from 'react';
import { Archive, Copy, FolderPlus, FolderSync, Unplug } from 'lucide-react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { useLibrarySummaries } from '../../../hooks/useLibrarySummaries';
import { hostApp } from '../../../services/host';
import { countOf } from '../../../utils/countOf';
import { formatBytes } from '../../../utils/format';
import { libraryName } from '../../../utils/libraryName';
import { useLibraryWindow } from '../LibraryWindowContext';
import { FolderField, NameField, useIsNewFolder } from './FolderField';
import { FormDialog } from './FormDialog';

interface LibraryDialogProps {
    path: string;
}

const Folder = ({ children }: { children: string }) => <code className="rounded-lg bg-content/5 px-3 py-1.5 text-[13px] break-all">{children}</code>;

export const AddLibraryDialog = () => {
    const { addLibrary } = useLibraryContext();
    const { close, closeAll } = useLibraryWindow();
    const [folder, setFolder] = useState('');
    const [name, setName] = useState('');
    const { isNew } = useIsNewFolder(folder);
    const add = async () => {
        if (await addLibrary(folder.trim(), name.trim())) closeAll();
    };
    return (
        <FormDialog title="Add a library" Icon={FolderPlus} confirmLabel="Add and scan" isPersistent={Boolean(folder || name)} isReady={isNew} onConfirm={add} onClose={close}>
            <FolderField value={folder} onChange={setFolder} />
            <NameField value={name} placeholder={folder ? libraryName(folder) : 'For example, Main'} onChange={setName} />
            <p>Adding a library does not move or copy any file. Other devices can look around in it; you decide about the rest in its settings.</p>
        </FormDialog>
    );
};

export const MoveLibraryDialog = ({ path }: LibraryDialogProps) => {
    const { moveLibrary, nameOf } = useLibraryContext();
    const { close, closeAll } = useLibraryWindow();
    const [folder, setFolder] = useState('');
    const { isNew } = useIsNewFolder(folder);
    const move = async () => {
        await moveLibrary(path, folder.trim());
        closeAll();
    };
    return (
        <FormDialog title={`New folder for ${nameOf(path)}`} Icon={FolderSync} confirmLabel="Use this folder" isPersistent={Boolean(folder)} isReady={isNew} onConfirm={move} onClose={close}>
            <p>For when you moved the folder yourself. <b className="text-content">YAVAM does not move any file.</b> The name, sharing settings, ratings and favourites stay.</p>
            <div className="grid gap-2"><span className="font-semibold text-content">Now</span><Folder>{path}</Folder></div>
            <FolderField value={folder} onChange={setFolder} />
        </FormDialog>
    );
};

export const DuplicateLibraryDialog = ({ path }: LibraryDialogProps) => {
    const { nameOf } = useLibraryContext();
    const { close, closeAll } = useLibraryWindow();
    const [folder, setFolder] = useState('');
    const [name, setName] = useState(`${nameOf(path)} copy`);
    const { isNew } = useIsNewFolder(folder);
    const summary = useLibrarySummaries([path])[path];
    const duplicate = async () => {
        await hostApp().DuplicateLibrary(path, folder.trim(), name.trim());
        closeAll();
    };
    return (
        <FormDialog title={`Duplicate ${nameOf(path)}`} Icon={Copy} confirmLabel={summary ? `Copy ${formatBytes(summary.bytes, 1)}` : 'Copy'} isPersistent={Boolean(folder)} isReady={isNew && Boolean(name.trim())} onConfirm={duplicate} onClose={close}>
            <p>Copies {summary ? `all ${countOf(summary.count, 'package')}` : 'every package'} to an empty folder and adds it as a new library. The original stays as it is.</p>
            <FolderField value={folder} onChange={setFolder} />
            <NameField value={name} onChange={setName} />
            <p>The copy starts hidden from other devices.</p>
        </FormDialog>
    );
};

export const ZipLibraryDialog = ({ path }: LibraryDialogProps) => {
    const { nameOf } = useLibraryContext();
    const { close, closeAll } = useLibraryWindow();
    const summary = useLibrarySummaries([path])[path];
    const save = async () => {
        if (await hostApp().SaveLibraryAsZip(path)) closeAll();
    };
    return (
        <FormDialog title={`Save ${nameOf(path)} as ZIP`} Icon={Archive} confirmLabel="Choose where to save…" onConfirm={save} onClose={close}>
            <p>Puts {summary ? `all ${countOf(summary.count, 'package')}` : 'every package'} into one ZIP file{summary && <> of about <b className="text-content">{formatBytes(summary.bytes, 1)}</b></>}. Packages are already compressed, so it does not get smaller.</p>
            <p>This can take a while. You can keep using YAVAM and stop it at any time.</p>
        </FormDialog>
    );
};

export const RemoveLibraryDialog = ({ path }: LibraryDialogProps) => {
    const { libraries, nameOf, removeLibrary } = useLibraryContext();
    const { close, closeAll } = useLibraryWindow();
    const [name] = useState(() => nameOf(path));
    const [isOnlyOne] = useState(libraries.length === 1);
    const summary = useLibrarySummaries([path])[path];
    const remove = async () => {
        if (!await removeLibrary(path)) return;
        if (isOnlyOne) closeAll();
        else close();
    };
    return (
        <FormDialog title={`Remove ${name} from YAVAM?`} Icon={Unplug} confirmLabel="Remove from YAVAM" cancelLabel="Keep it" isDangerous onConfirm={remove} onClose={close}>
            <p><b className="text-content">No file is deleted.</b> {summary ? countOf(summary.count, 'package') : 'All packages'} stay in this folder, and VaM keeps loading them:</p>
            <Folder>{path}</Folder>
            <p>Ratings and favourites are kept, so they return if you add the folder again. Its name and sharing settings are forgotten.</p>
            {isOnlyOne && <p className="text-content">It is your only library, so YAVAM will be empty until you add one.</p>}
        </FormDialog>
    );
};
