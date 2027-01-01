import { useId } from 'react';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { KeepRule } from '../../../services/cleanup';
import { shownFolder } from '../cleanupFindings';
import { CleanupSelection } from '../useCleanupSelection';

const RULES: { value: KeepRule; label: string }[] = [
    { value: 'folder', label: 'In a folder' },
    { value: 'newest', label: 'Newest' },
    { value: 'oldest', label: 'Oldest' },
];
const ANY_FOLDER = '*';

/** Chooses which copy of each duplicate is suggested for keeping. */
export const KeepRulePicker = ({ selection: { preference, setPreference, folders } }: { selection: CleanupSelection }) => {
    const folderId = useId();
    return (
        <div className="grid gap-2">
            <span className="text-sm font-medium text-content">Suggest keeping the copy</span>
            <SegmentedControl ariaLabel="Suggest keeping the copy" isWide options={RULES} value={preference.rule} onChange={rule => setPreference({ ...preference, rule })} />
            {preference.rule === 'folder' && (
                <>
                    <label htmlFor={folderId} className="sr-only">Which folder</label>
                    <select
                        id={folderId}
                        value={preference.folder ?? ANY_FOLDER}
                        onChange={e => setPreference({ rule: 'folder', folder: e.target.value === ANY_FOLDER ? null : e.target.value })}
                        className="w-full h-10 md:h-9 px-2 rounded-xl bg-raised text-sm text-content focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                        <option value={ANY_FOLDER}>Any folder</option>
                        {folders.map(({ folder, total }) => <option key={folder} value={folder}>{shownFolder(folder)} ({total.toLocaleString()})</option>)}
                    </select>
                    <p className="text-xs text-muted">If that is not clear, every copy stays until you choose.</p>
                </>
            )}
        </div>
    );
};
