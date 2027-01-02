import { BookLock, X } from 'lucide-react';
import { useToasts } from '../../context/ToastContext';
import { OwnFileFolder } from '../../services/ownFileFolders';
import { countOf } from '../../utils/countOf';
import { libraryName } from '../../utils/libraryName';
import { useLibraryWindow } from '../library-manager/LibraryWindowContext';
import { SettingToggle } from '../settings/components/SettingRow';
import { useOwnFileFolders } from './useOwnFileFolders';

/** Opens the list of what could not be read. */
export const UnreadFilesLink = ({ children }: { children: string }) => {
    const { open } = useLibraryWindow();
    return <button type="button" className="text-accent-text hover:underline" onClick={() => open('unread-files')}>{children}</button>;
};

/** How far reading has come. */
const ReadingProgress = ({ folder: { state, isReachable, files, unreadCount } }: { folder: OwnFileFolder }) => {
    if (state === 'off') return null;
    return (
        <p role="status" className="text-[13px] leading-[18px] text-soft">
            {state === 'reading' ? 'Reading your own files…'
                : !isReachable ? 'Not connected right now. What YAVAM read last still counts.'
                : unreadCount > 0 ? <><span className="font-semibold text-warning">{countOf(unreadCount, 'item')} could not be read.</span> <UnreadFilesLink>See which…</UnreadFilesLink></>
                : `Read. ${countOf(files, 'file')} of yours ${files === 1 ? 'uses' : 'use'} packages.`}
        </p>
    );
};

/** For a library that is AddonPackages of a game: whether the user's own files next to it are read. */
export const OwnFilesSwitch = ({ library }: { library: string }) => {
    const { folders, setRead } = useOwnFileFolders();
    const folder = folders.find(({ libraries }) => libraries.includes(library));
    if (!folder) return null;
    return (
        <div>
            <SettingToggle
                title="Protect packages my own files use"
                note="YAVAM also reads Custom and Saves next to this folder, and never changes them."
                checked={folder.state !== 'off'}
                onChange={isOn => { void setRead(folder.path, isOn); }}
            />
            <ReadingProgress folder={folder} />
        </div>
    );
};

/** Folders that are only read, because no library belongs to them. */
export const OwnFileFolders = () => {
    const { folders, setRead } = useOwnFileFolders();
    const { addToast } = useToasts();
    const loose = folders.filter(({ isLoose }) => isLoose);
    if (loose.length === 0) return null;

    const stopReading = async (path: string) => {
        if (await setRead(path, false)) addToast(`YAVAM no longer reads ${libraryName(path)}. No file was deleted.`, 'success');
    };
    return (
        <section aria-label="Your own files" className="grid grid-cols-1 gap-2 px-2 pt-1">
            <div>
                <h3 className="text-sm font-semibold text-content">Your own files</h3>
                <p className="text-[13px] leading-[18px] text-soft">Only read, so YAVAM knows which packages they use.</p>
            </div>
            {loose.map(folder => (
                <div key={folder.path} className="flex items-center gap-2.5">
                    <BookLock size={17} className="shrink-0 text-soft" />
                    <div className="flex-1 min-w-0">
                        <p title={folder.path} className="truncate text-sm font-semibold text-content">{libraryName(folder.path)}</p>
                        <ReadingProgress folder={folder} />
                    </div>
                    <button aria-label={`Stop reading ${libraryName(folder.path)}`} title="Stop reading it" onClick={() => { void stopReading(folder.path); }} className="w-10 h-10 shrink-0 grid place-items-center rounded-full text-soft hover:text-content hover:bg-content/10"><X size={16} /></button>
                </div>
            ))}
        </section>
    );
};
