import { useState } from 'react';
import { AlertTriangle, FolderOpen } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useNativeWindow } from '../../../hooks/useNativeWindow';
import { hostApp } from '../../../services/host';
import { describeBackendError } from '../../../utils/passwordRules';
import { FolderCheck, FolderChoice } from './useFolderChoice';

const useFolderWindow = (onPick: (folder: string) => void) => {
    const { isOpen, during, shield } = useNativeWindow('folder');
    const [error, setError] = useState('');
    const open = async () => {
        setError('');
        try {
            const picked: string = await during(() => hostApp().SelectDirectory());
            if (picked) onPick(picked);
        } catch (failure) {
            setError(`The folder window could not be opened: ${describeBackendError(failure)}`);
        }
    };
    return { isOpen, error, open, shield };
};

interface RefusalProps {
    check: FolderCheck;
    isSuggestionKnown: boolean;
    onUse: (folder: string) => void;
}

const Refusal = ({ check: { message, suggestion }, isSuggestionKnown, onUse }: RefusalProps) => (
    <div role="alert" className="grid gap-3 rounded-xl bg-warning/15 px-3.5 py-3 text-sm text-content">
        <p className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="shrink-0 mt-px text-warning" />
            <span>{message}{isSuggestionKnown && ' That folder is already one of your libraries.'}</span>
        </p>
        {suggestion && !isSuggestionKnown && <Button size="sm" className="ml-7 justify-self-start" type="button" title={suggestion} onClick={() => onUse(suggestion)}>Use AddonPackages</Button>}
    </div>
);

interface FolderFieldProps {
    choice: FolderChoice;
    placeholder?: string;
}

export const FolderField = ({ choice, placeholder = 'Choose a folder' }: FolderFieldProps) => {
    const { typed, setFolder, check, isKnown, isSuggestionKnown } = choice;
    const folderWindow = useFolderWindow(setFolder);
    return (
        <div className="grid gap-2">
            <span className="font-semibold text-content">Folder</span>
            <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                    <Input aria-label="Folder" autoFocus aria-invalid={isKnown || check?.isRefused} value={typed} placeholder={placeholder} spellCheck={false} onChange={e => setFolder(e.target.value)} error={isKnown ? 'This folder is already one of your libraries.' : folderWindow.error || undefined} />
                </div>
                <Button variant="secondary" icon={<FolderOpen size={16} />} onClick={folderWindow.open} disabled={folderWindow.isOpen} type="button">Browse…</Button>
            </div>
            {check?.isRefused && <Refusal check={check} isSuggestionKnown={isSuggestionKnown} onUse={setFolder} />}
            {check && !check.isRefused && check.message && <p role="status" className="text-muted">{check.message}</p>}
            {folderWindow.shield}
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
