import { Package, Upload, X } from 'lucide-react';
import clsx from 'clsx';
import { isHost } from '../../services/host';
import { formatBytes } from '../../utils/format';

const AREA = 'flex flex-wrap items-center justify-center gap-x-3 gap-y-1 p-4 rounded-2xl border-2 border-dashed border-line-strong';

/** A browser can also open its own file window; the desktop app needs paths, which only dropping gives it. */
export const DropHint = ({ onChoose }: { onChoose: (files: File[]) => void }) => (isHost() ? (
    <div className={AREA}><Upload size={20} aria-hidden="true" /><span>Drop more .var files here</span></div>
) : (
    <label className={clsx(AREA, 'cursor-pointer hover:bg-content/5 focus-within:ring-2 focus-within:ring-content')}>
        <Upload size={20} aria-hidden="true" />
        <span><b className="text-accent-text">Choose files</b><span className="max-md:hidden"> or drop .var files here</span></span>
        {/* Phones do not know .var, and some would not let it be picked if only that was accepted. */}
        <input type="file" multiple className="sr-only" onChange={event => { onChoose([...(event.target.files ?? [])]); event.target.value = ''; }} />
    </label>
));

interface StagedFileRowProps {
    name: string;
    size: number;
    /** In how many of the chosen libraries it is new. */
    newIn: number;
    targetCount: number;
    onRemove: () => void;
}

export const StagedFileRow = ({ name, size, newIn, targetCount, onRemove }: StagedFileRowProps) => {
    const isDuplicate = newIn === 0 && targetCount > 0;
    const state = targetCount === 0 ? '' : isDuplicate ? 'Already there, skipped' : newIn === targetCount ? 'New' : `New in ${newIn} of ${targetCount}`;
    return <li className="min-h-12 flex items-center gap-3">
        <span aria-hidden="true" className={clsx('w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-content/5', isDuplicate && 'opacity-50')}><Package size={18} /></span>
        <span className={clsx('flex-1 min-w-0', isDuplicate && 'opacity-60')}>
            <b className="block truncate text-content" title={name}>{name}</b>
            <small className="block text-[13px]">{formatBytes(size)}</small>
        </span>
        <small className="shrink-0 text-[13px]">{state}</small>
        <button type="button" onClick={onRemove} aria-label={`Leave out ${name}`} className="w-9 h-9 shrink-0 grid place-items-center rounded-xl text-muted hover:text-content hover:bg-content/10"><X size={16} /></button>
    </li>;
};
