import { Package, Upload, X } from 'lucide-react';
import clsx from 'clsx';
import { isHost } from '../../services/host';
import { formatBytes } from '../../utils/format';
import { isSamePath } from '../../utils/normalizePath';

const ACCEPTED_FILES = '.var,.disabled';

/** A browser can also open its own file window; the desktop app needs paths, which only dropping gives it. */
export const DropHint = ({ onChoose }: { onChoose: (files: File[]) => void }) => (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 p-4 rounded-2xl border-2 border-dashed border-line-strong">
        <Upload size={20} aria-hidden="true" />
        {isHost() ? <span>Drop more .var files here</span> : (
            <span>Drop more .var files here, or <label className="font-semibold text-accent-text cursor-pointer hover:underline focus-within:underline">
                choose files
                <input type="file" multiple accept={ACCEPTED_FILES} className="sr-only" onChange={event => { onChoose([...(event.target.files ?? [])]); event.target.value = ''; }} />
            </label></span>
        )}
    </div>
);

interface TargetChoiceProps {
    libraries: string[];
    selected: string;
    nameOf: (library: string) => string;
    onChange: (library: string) => void;
}

export const TargetChoice = ({ libraries, selected, nameOf, onChange }: TargetChoiceProps) => (
    <div className="grid grid-cols-1 gap-2">
        <span className="font-semibold text-content">Add to</span>
        <div role="group" aria-label="Add to" className="flex flex-wrap gap-2">
            {libraries.map(library => {
                const isSelected = isSamePath(library, selected);
                return (
                    <button key={library} type="button" title={isHost() ? library : undefined} aria-pressed={isSelected} onClick={() => onChange(library)}
                        className={clsx('max-w-full h-10 px-4 rounded-xl font-semibold truncate transition-colors', isSelected ? 'bg-accent text-accent-ink' : 'bg-content/5 text-soft hover:text-content hover:bg-content/10')}>
                        {nameOf(library)}
                    </button>
                );
            })}
        </div>
    </div>
);

interface StagedFileRowProps {
    name: string;
    size: number;
    isDuplicate: boolean;
    onRemove: () => void;
}

export const StagedFileRow = ({ name, size, isDuplicate, onRemove }: StagedFileRowProps) => (
    <li className="min-h-12 flex items-center gap-3">
        <span aria-hidden="true" className={clsx('w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-content/5', isDuplicate && 'opacity-50')}><Package size={18} /></span>
        <span className={clsx('flex-1 min-w-0', isDuplicate && 'opacity-60')}>
            <b className="block truncate text-content" title={name}>{name}</b>
            <small className="block text-[13px]">{formatBytes(size)}</small>
        </span>
        <small className="shrink-0 text-[13px]">{isDuplicate ? 'Already there, skipped' : 'New'}</small>
        <button type="button" onClick={onRemove} aria-label={`Leave out ${name}`} className="w-9 h-9 shrink-0 grid place-items-center rounded-xl text-muted hover:text-content hover:bg-content/10"><X size={16} /></button>
    </li>
);
