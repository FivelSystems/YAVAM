import { useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderOpen } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useLibraryContext } from '../../../context/LibraryContext';
import { hostApp } from '../../../services/host';
import { isSamePath } from '../../../utils/normalizePath';
import { describeBackendError } from '../../../utils/passwordRules';

/** How long the last click of a double click in the folder window may take to reach the page behind it. */
const STRAY_CLICK_MS = 400;

/** True for a folder that can become a library. */
export const useIsNewFolder = (folder: string) => {
    const { libraries } = useLibraryContext();
    const isKnown = libraries.some(path => isSamePath(path, folder.trim()));
    return { isKnown, isNew: Boolean(folder.trim()) && !isKnown };
};

const useFolderWindow = (onPick: (folder: string) => void) => {
    const [isOpen, setIsOpen] = useState(false);
    const [error, setError] = useState('');
    const open = async () => {
        setIsOpen(true);
        setError('');
        try {
            const picked: string = await hostApp().SelectDirectory();
            if (picked) onPick(picked);
        } catch (failure) {
            setError(`The folder window could not be opened: ${describeBackendError(failure)}`);
        } finally {
            setTimeout(() => setIsOpen(false), STRAY_CLICK_MS);
        }
    };
    return { isOpen, error, open };
};

interface FolderFieldProps {
    value: string;
    placeholder?: string;
    onChange: (folder: string) => void;
}

export const FolderField = ({ value, placeholder = 'Choose a folder', onChange }: FolderFieldProps) => {
    const { isKnown } = useIsNewFolder(value);
    const folderWindow = useFolderWindow(onChange);
    return (
        <div className="grid gap-2">
            <span className="font-semibold text-content">Folder</span>
            <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                    <Input aria-label="Folder" autoFocus value={value} placeholder={placeholder} spellCheck={false} onChange={e => onChange(e.target.value)} error={isKnown ? 'This folder is already one of your libraries.' : folderWindow.error || undefined} />
                </div>
                <Button variant="secondary" icon={<FolderOpen size={16} />} onClick={folderWindow.open} disabled={folderWindow.isOpen} type="button">Browse…</Button>
            </div>
            {folderWindow.isOpen && createPortal(<div data-testid="folder-window-shield" className="fixed inset-0 z-[80] cursor-wait" />, document.body)}
        </div>
    );
};

interface NameFieldProps {
    value: string;
    placeholder?: string;
    onChange: (name: string) => void;
}

export const NameField = ({ value, placeholder, onChange }: NameFieldProps) => (
    <label className="grid gap-2 font-semibold text-content">
        Name
        <Input value={value} placeholder={placeholder} maxLength={100} onChange={e => onChange(e.target.value)} />
    </label>
);
