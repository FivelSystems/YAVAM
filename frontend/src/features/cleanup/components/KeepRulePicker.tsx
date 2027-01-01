import { useId } from 'react';
import clsx from 'clsx';
import { KeepRule } from '../cleanupFindings';
import { CleanupSelection } from '../useCleanupSelection';

const RULES: { id: KeepRule; label: string }[] = [
    { id: 'folder', label: 'In a folder' },
    { id: 'newest', label: 'Newest' },
    { id: 'oldest', label: 'Oldest' },
];
const ANY_FOLDER = '*';
export const MAIN_FOLDER_LABEL = 'Main folder';

/** Chooses which copy of each duplicate is suggested for keeping. */
export const KeepRulePicker = ({ selection: { preference, setPreference, folders } }: { selection: CleanupSelection }) => {
    const folderId = useId();
    return (
        <div className="grid gap-2">
            <span className="text-sm font-medium text-content">Suggest keeping the copy</span>
            <div role="group" aria-label="Suggest keeping the copy" className="flex gap-1 p-1 rounded-lg bg-raised">
                {RULES.map(({ id, label }) => (
                    <button
                        key={id}
                        aria-pressed={preference.rule === id}
                        onClick={() => setPreference({ ...preference, rule: id })}
                        className={clsx('flex-1 min-h-[36px] md:min-h-0 px-2 py-1.5 rounded text-xs font-medium transition-colors', preference.rule === id ? 'bg-float text-content shadow' : 'text-soft hover:text-content')}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {preference.rule === 'folder' && (
                <>
                    <label htmlFor={folderId} className="sr-only">Which folder</label>
                    <select
                        id={folderId}
                        value={preference.folder ?? ANY_FOLDER}
                        onChange={e => setPreference({ rule: 'folder', folder: e.target.value === ANY_FOLDER ? null : e.target.value })}
                        className="w-full h-10 md:h-9 px-2 rounded-lg bg-raised border border-line-strong text-sm text-content focus:outline-none focus:ring-2 focus:ring-accent"
                    >
                        <option value={ANY_FOLDER}>Any folder</option>
                        {folders.map(({ folder, total }) => <option key={folder} value={folder}>{folder || MAIN_FOLDER_LABEL} ({total.toLocaleString()})</option>)}
                    </select>
                    <p className="text-xs text-muted">If that is not clear, every copy stays until you choose.</p>
                </>
            )}
        </div>
    );
};
