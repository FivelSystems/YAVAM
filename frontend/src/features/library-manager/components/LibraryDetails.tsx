import { useEffect, useRef, useState } from 'react';
import { Archive, Copy, FolderOpen, Unplug } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useLibraryContext } from '../../../context/LibraryContext';
import { hostApp } from '../../../services/host';
import { LibrarySummary } from '../../../services/libraries';
import { Library } from '../../../types';
import { SettingToggle } from '../../settings/components/SettingRow';
import { PausedNote } from '../../game-folder/PausedNote';
import { OwnFilesSwitch } from '../../own-files/OwnFileFolders';
import { useLibraryWindow } from '../LibraryWindowContext';
import { ScanLine } from './LibraryStatus';
import { SharingSettings } from './SharingSettings';

/** Saves when the field is left, and also when the window closes around it. */
const LibraryNameField = ({ library }: { library: Library }) => {
    const { nameOf, changeLibrary } = useLibraryContext();
    const shownName = nameOf(library.path);
    const [typed, setTyped] = useState(shownName);
    const latest = useRef({ typed, shownName });
    latest.current = { typed, shownName };

    const save = () => {
        const name = latest.current.typed.trim();
        if (name && name !== latest.current.shownName) void changeLibrary(library.path, { label: name });
    };
    const leave = () => {
        save();
        if (!typed.trim()) setTyped(shownName);
    };
    useEffect(() => save, []);

    return (
        <label className="grid gap-2 text-sm font-semibold text-content">
            Name
            <Input value={typed} onChange={e => setTyped(e.target.value)} onBlur={leave} onKeyDown={e => { if (e.key === 'Enter') leave(); }} maxLength={100} className="font-semibold text-base" />
        </label>
    );
};

interface LibraryDetailsProps {
    library: Library;
    summary?: LibrarySummary;
}

/** Everything about one library. Only on the computer that runs YAVAM. */
export const LibraryDetails = ({ library, summary }: LibraryDetailsProps) => {
    const { changeLibrary } = useLibraryContext();
    const { open } = useLibraryWindow();
    const { path } = library;

    return (
        <div className="grid gap-7 content-start">
            <PausedNote library={path} />
            <section aria-label="This library" className="grid gap-3">
                <LibraryNameField library={library} />
                <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-content">Folder</p>
                        <code className="block mt-1 rounded-lg bg-content/5 px-3 py-1.5 text-[13px] text-soft break-all">{path}</code>
                    </div>
                    <button aria-label="Open folder" title="Open folder" onClick={() => hostApp().OpenFolderInExplorer(path)} className="w-10 h-10 shrink-0 self-end grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10"><FolderOpen size={17} /></button>
                    <Button variant="secondary" className="self-end" onClick={() => open('move', path)}>Change…</Button>
                </div>
                <SettingToggle title="Include subfolders" checked={library.includeSubfolders} onChange={includeSubfolders => { void changeLibrary(path, { includeSubfolders }); }} />
                <OwnFilesSwitch library={path} />
                <ScanLine path={path} summary={summary} lastScannedAt={library.lastScannedAt} />
            </section>

            <SharingSettings library={library} onSetPassword={() => open('password', path)} />

            <section aria-label="The whole library" className="grid gap-3">
                <h3 className="text-base font-semibold text-content">The whole library</h3>
                <div className="flex flex-wrap gap-2.5">
                    <Button variant="secondary" icon={<Copy size={15} />} onClick={() => open('duplicate', path)}>Duplicate…</Button>
                    <Button variant="secondary" icon={<Archive size={15} />} onClick={() => open('zip', path)}>Save as ZIP…</Button>
                    <Button variant="danger" icon={<Unplug size={15} />} onClick={() => open('remove', path)}>Remove from YAVAM…</Button>
                </div>
            </section>
        </div>
    );
};
