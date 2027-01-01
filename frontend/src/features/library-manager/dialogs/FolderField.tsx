import { FolderOpen } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useLibraryContext } from '../../../context/LibraryContext';
import { hostApp } from '../../../services/host';
import { isSamePath } from '../../../utils/normalizePath';

/** True for a folder that can become a library. */
export const useIsNewFolder = (folder: string) => {
    const { libraries } = useLibraryContext();
    const isKnown = libraries.some(path => isSamePath(path, folder.trim()));
    return { isKnown, isNew: Boolean(folder.trim()) && !isKnown };
};

interface FolderFieldProps {
    value: string;
    placeholder?: string;
    onChange: (folder: string) => void;
}

export const FolderField = ({ value, placeholder = 'Choose a folder', onChange }: FolderFieldProps) => {
    const { isKnown } = useIsNewFolder(value);
    const browse = async () => {
        const picked: string = await hostApp().SelectDirectory();
        if (picked) onChange(picked);
    };
    return (
        <div className="grid gap-2">
            <span className="font-semibold text-content">Folder</span>
            <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                    <Input aria-label="Folder" autoFocus value={value} placeholder={placeholder} spellCheck={false} onChange={e => onChange(e.target.value)} error={isKnown ? 'This folder is already one of your libraries.' : undefined} />
                </div>
                <Button variant="secondary" icon={<FolderOpen size={16} />} onClick={browse} type="button">Browse…</Button>
            </div>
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
