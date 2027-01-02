import { useState } from 'react';
import { FileWarning, RefreshCw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { useToasts } from '../../context/ToastContext';
import { retryOwnFiles } from '../../services/ownFileFolders';
import { libraryName } from '../../utils/libraryName';
import { NamePrivacy } from '../../utils/shownName';
import { useLibraryWindow } from '../library-manager/LibraryWindowContext';
import { kindOf, UNREAD_REASONS } from './ownFileWords';
import { useOwnFileFolders } from './useOwnFileFolders';

/** What could not be read, and why nobody can say that nothing uses a package. */
export const UnreadFilesDialog = ({ privacy }: { privacy: NamePrivacy }) => {
    const { close } = useLibraryWindow();
    const { addToast } = useToasts();
    const { folders, setFolders } = useOwnFileFolders();
    const [isTrying, setIsTrying] = useState(false);
    const incomplete = folders.filter(({ state }) => state === 'partial');
    const unread = incomplete.flatMap(folder => folder.unread.map(item => ({ ...item, game: libraryName(folder.path) })));
    const more = incomplete.reduce((sum, { unreadCount }) => sum + unreadCount, 0) - unread.length;
    const away = incomplete.filter(({ isReachable }) => !isReachable);

    const tryAgain = async () => {
        setIsTrying(true);
        try {
            const next = await retryOwnFiles();
            setFolders(next);
            if (next.every(({ state }) => state === 'done' || state === 'off')) {
                addToast('All of your own files are read now.', 'success');
                close();
            }
        } catch (error) {
            console.error('Could not read the own files again:', error);
            addToast('Your own files could not be read again.', 'error');
        } finally {
            setIsTrying(false);
        }
    };

    return (
        <Modal
            isOpen onClose={close} size="lg" tone="warning" Icon={FileWarning}
            title="Not all of your own files could be read"
            footer={(
                <>
                    <Button variant="secondary" onClick={close}>Close</Button>
                    <Button icon={<RefreshCw size={16} />} loading={isTrying} onClick={() => { void tryAgain(); }}>Try again</Button>
                </>
            )}
        >
            <div className="grid grid-cols-1 gap-3 text-sm text-soft">
                <p>Until these can be read, YAVAM does not call any package unused.</p>
                {away.map(({ path }) => <p key={path}><b className="text-content">{libraryName(path)}</b> is not connected right now.</p>)}
                <ul className="grid grid-cols-1">
                    {unread.map(({ name, kind, folder, reason, game }) => (
                        <li key={`${game}/${folder}/${name}`} className="py-1.5 min-w-0">
                            <b className="block truncate font-semibold text-content">{privacy.hidePackageNames ? 'Hidden name' : name}</b>
                            <small className="block text-[13px] leading-[18px] [overflow-wrap:anywhere]">{[kindOf(kind), !privacy.hidePackageNames && [game, ...folder.split('/')].filter(Boolean).join(' / '), UNREAD_REASONS[reason]].filter(Boolean).join(' · ')}</small>
                        </li>
                    ))}
                </ul>
                {more > 0 && <p>And {more.toLocaleString()} more.</p>}
            </div>
        </Modal>
    );
};
