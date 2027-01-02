import { useState } from 'react';
import clsx from 'clsx';
import { Folder } from 'lucide-react';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { KeepRule } from '../../../services/cleanup';
import { countOf } from '../../../utils/countOf';
import { isUndecided, shownFolder } from '../cleanupFindings';
import { CleanupSelection } from '../useCleanupSelection';

const RULES: { value: KeepRule; label: string }[] = [
    { value: 'folder', label: 'In a folder' },
    { value: 'newest', label: 'Newest' },
    { value: 'oldest', label: 'Oldest' },
];
const FOLDERS_SHOWN = 6;

interface FolderChipProps {
    label: string;
    total?: number;
    isChosen: boolean;
    onChoose: () => void;
}

const FolderChip = ({ label, total, isChosen, onChoose }: FolderChipProps) => (
    <button
        role="radio"
        aria-checked={isChosen}
        onClick={onChoose}
        className={clsx(
            'inline-flex items-center gap-1.5 max-w-full h-[30px] max-md:h-[38px] max-md:shrink-0 pl-2.5 pr-3 rounded-lg text-[12.5px] font-semibold',
            isChosen ? 'bg-duplicate text-status-ink' : 'bg-content/10 text-content hover:bg-content/15',
        )}
    >
        <Folder size={14} className="shrink-0" />
        <span className="truncate">{label}</span>
        {total !== undefined && <small className={clsx(!isChosen && 'text-soft')}>{total.toLocaleString()}</small>}
    </button>
);

/** Says that marks are on their way, or which duplicates the rule could not decide. */
const RuleOutcome = ({ selection: { preference, findings: { duplicateSets }, isPicked, isLoading } }: { selection: CleanupSelection }) => {
    const undecided = duplicateSets.filter(set => isUndecided(set, isPicked)).length;
    if (isLoading) return <p role="status" className="text-[13px] leading-5 text-muted">Working out which copies go…</p>;
    if (undecided === 0) return null;
    return (
        <p role="status" className="text-[13px] leading-5 font-semibold text-warning">
            {countOf(undecided, 'duplicate')} left for you to choose{preference.rule === 'folder' ? ', because this folder choice does not fit exactly one copy. Newest or Oldest can decide those.' : ', because the copies have different file names.'}
        </p>
    );
};

/** Chooses which copy of each duplicate is suggested for keeping. */
export const KeepRulePicker = ({ selection }: { selection: CleanupSelection }) => {
    const { preference, setPreference, folders } = selection;
    const [showsAll, setShowsAll] = useState(false);
    const listed = showsAll ? folders : folders.filter(({ folder }, index) => index < FOLDERS_SHOWN || folder === preference.folder);
    const choose = (folder: string | null) => setPreference({ rule: 'folder', folder });
    return (
        <div className="grid grid-cols-1 gap-2">
            <span className="text-[13px] text-soft">Suggest keeping the copy</span>
            <SegmentedControl ariaLabel="Suggest keeping the copy" isWide options={RULES} value={preference.rule} onChange={rule => setPreference({ ...preference, rule })} />
            {preference.rule === 'folder' && (
                <>
                    <div role="radiogroup" aria-label="Which folder" className="flex flex-wrap gap-1.5 max-md:flex-nowrap max-md:overflow-x-auto max-md:-mx-4 max-md:px-4 [scrollbar-width:none]">
                        <FolderChip label="Any folder" isChosen={preference.folder === null} onChoose={() => choose(null)} />
                        {listed.map(({ folder, total }) => <FolderChip key={folder} label={shownFolder(folder)} total={total} isChosen={preference.folder === folder} onChoose={() => choose(folder)} />)}
                    </div>
                    {folders.length > FOLDERS_SHOWN && (
                        <button onClick={() => setShowsAll(!showsAll)} className="justify-self-start text-[13px] font-semibold text-accent-text hover:underline">
                            {showsAll ? 'Fewer folders' : `${(folders.length - listed.length).toLocaleString()} more folders`}
                        </button>
                    )}
                </>
            )}
            <RuleOutcome selection={selection} />
        </div>
    );
};
