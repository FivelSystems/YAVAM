import { useState } from 'react';
import { AlertTriangle, FolderOpen } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { RadioChoice } from '../../../components/ui/RadioChoice';
import { useNativeWindow } from '../../../hooks/useNativeWindow';
import { hostApp } from '../../../services/host';
import { describeBackendError } from '../../../utils/passwordRules';
import { SettingToggle } from '../../settings/components/SettingRow';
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
    /** Offered where the folder can be read without becoming a library. */
    onOnlyRead?: () => void;
}

const Refusal = ({ check: { message, suggestion }, isSuggestionKnown, onUse, onOnlyRead }: RefusalProps) => (
    <div role="alert" className="grid gap-3 rounded-xl bg-warning/15 px-3.5 py-3 text-sm text-content">
        <p className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="shrink-0 mt-px text-warning" />
            <span>{message}{isSuggestionKnown && ' That folder is already one of your libraries.'}</span>
        </p>
        {((suggestion && !isSuggestionKnown) || onOnlyRead) && (
            <div className="ml-7 flex flex-wrap gap-2">
                {suggestion && !isSuggestionKnown && <Button size="sm" type="button" title={suggestion} onClick={() => onUse(suggestion)}>Use AddonPackages</Button>}
                {onOnlyRead && <Button size="sm" variant="secondary" type="button" onClick={onOnlyRead}>Only read my own files in it</Button>}
            </div>
        )}
    </div>
);

const ONLY_READ_NOTE = 'YAVAM learns which packages your own files use, and never changes anything in there.';

const FolderUse = ({ isOnlyRead, setIsOnlyRead }: FolderChoice) => (
    <div role="radiogroup" aria-label="What to do with this folder" className="grid gap-1.5">
        <p>This looks like your own files, not packages.</p>
        <RadioChoice name="folder-use" isOn={isOnlyRead} title="Only read it" note={ONLY_READ_NOTE} onPick={() => setIsOnlyRead(true)} />
        <RadioChoice name="folder-use" isOn={!isOnlyRead} title="Add it as a library" note="If there are .var files in it too." onPick={() => setIsOnlyRead(false)} />
    </div>
);

interface FolderFieldProps {
    choice: FolderChoice;
    placeholder?: string;
    /** Also offers to read the user's own files, where there are some. */
    offersOwnFiles?: boolean;
}

export const FolderField = ({ choice, placeholder = 'Choose a folder', offersOwnFiles = false }: FolderFieldProps) => {
    const { typed, setFolder, check, isKnown, isSuggestionKnown, canOnlyRead, isOnlyRead, setIsOnlyRead } = choice;
    const isReadingGame = offersOwnFiles && check?.kind === 'game' && isOnlyRead;
    const isContent = offersOwnFiles && check?.kind === 'scenes';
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
            {check?.isRefused && !isReadingGame && <Refusal check={check} isSuggestionKnown={isSuggestionKnown} onUse={setFolder} onOnlyRead={offersOwnFiles && canOnlyRead ? () => setIsOnlyRead(true) : undefined} />}
            {isReadingGame && <p role="status">{ONLY_READ_NOTE} It does not become a library.</p>}
            {isContent && <FolderUse {...choice} />}
            {check && !check.isRefused && !isContent && check.message && <p role="status" className="text-muted">{check.message}</p>}
            {offersOwnFiles && !check?.isRefused && check?.game && <SettingToggle title="Protect packages my own files use" note="YAVAM also reads Custom and Saves next to this folder. It never changes anything in them." checked={choice.protectsOwnFiles} onChange={choice.setProtectsOwnFiles} />}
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
