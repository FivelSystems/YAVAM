import { KeyboardEvent } from 'react';
import clsx from 'clsx';
import { Reorder, useDragControls } from 'framer-motion';
import { Check, EyeOff, GripVertical, Layers, Lock } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useLibraryContext } from '../../../context/LibraryContext';
import { LibrarySummary } from '../../../services/libraries';
import { Library } from '../../../types';
import { countOf } from '../../../utils/countOf';
import { LibraryStatus } from './LibraryStatus';

export const ROW = 'relative flex items-center gap-1 min-h-[60px] rounded-xl';
export const ROW_SELECTED = 'bg-gloss text-accent-ink shadow-candy';
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };

export const OpenNow = () => <span className="inline-flex shrink-0 items-center gap-1.5 px-2 text-[13px] font-semibold"><Check size={14} />Open now</span>;

const ShownTick = ({ name, path }: { name: string; path: string }) => {
    const { shownLibraries, isMixed, toggleShown } = useLibraryContext();
    const isShown = shownLibraries.includes(path);
    const isLastShown = isShown && !isMixed;
    return (
        <button
            role="checkbox"
            aria-checked={isShown}
            aria-disabled={isLastShown || undefined}
            aria-label={`Show ${name}`}
            title={isLastShown ? 'At least one is shown' : isShown ? 'Do not show this one' : 'Show it together with the others'}
            onClick={() => toggleShown(path)}
            className={clsx('w-[22px] h-[22px] mr-2 shrink-0 grid place-items-center rounded-md', isShown ? 'bg-content text-inverse' : 'border-2 border-current opacity-60', isLastShown && 'cursor-default')}
        >
            {isShown && <Check size={14} strokeWidth={3} />}
        </button>
    );
};

interface LibraryRowProps {
    library: Library;
    summary?: LibrarySummary;
    isSelected: boolean;
    onSelect: () => void;
    onMove: (step: number) => void;
    onOpen: () => void;
}

/** One library in the list on a computer: drag to reorder, tick to show it with others, select to set it up. */
export const LibraryRow = ({ library, summary, isSelected, onSelect, onMove, onOpen }: LibraryRowProps) => {
    const { libraries, activeLibraryPath, isMixed, nameOf } = useLibraryContext();
    const controls = useDragControls();
    const { path, isVisible, isLocked } = library;
    const name = nameOf(path);
    const moveWithKeys = (e: KeyboardEvent) => {
        if (!STEPS[e.key]) return;
        e.preventDefault();
        onMove(STEPS[e.key]);
    };

    return (
        <Reorder.Item value={path} dragListener={false} dragControls={controls} className={clsx(ROW, 'pr-2.5 pl-1', isSelected ? ROW_SELECTED : 'hover:bg-content/10')}>
            <button
                aria-label={`Move ${name}. Use the up and down arrow keys`}
                title="Drag to reorder"
                onPointerDown={e => controls.start(e)}
                onKeyDown={moveWithKeys}
                className="w-7 h-11 shrink-0 grid place-items-center opacity-60 cursor-grab active:cursor-grabbing touch-none"
            >
                <GripVertical size={16} />
            </button>
            {libraries.length > 1 && <ShownTick name={name} path={path} />}
            <button aria-pressed={isSelected} onClick={onSelect} onDoubleClick={onOpen} className="flex-1 min-w-0 self-stretch text-left">
                <b className="flex items-center gap-1.5 font-display text-[15px] font-medium">
                    <span className="truncate">{name}</span>
                    {isVisible && isLocked && <Lock size={13} className="shrink-0" aria-label="Locked on other devices" />}
                    {!isVisible && <EyeOff size={13} className="shrink-0" aria-label="Hidden from other devices" />}
                </b>
                <small className={clsx('block text-[13px] tabular-nums', !isSelected && 'text-soft')}><LibraryStatus path={path} summary={summary} /></small>
            </button>
            {path === activeLibraryPath && !isMixed
                ? <OpenNow />
                : <Button size="sm" variant="secondary" title={isMixed ? 'Show only this one' : undefined} onClick={onOpen} className={clsx(isSelected && 'bg-white/30 text-inherit enabled:hover:bg-white/40')}>Open</Button>}
        </Reorder.Item>
    );
};

interface AllLibrariesRowProps {
    summaries: Record<string, LibrarySummary>;
    onOpened: () => void;
}

/** Every library in one grid. Only a way of looking: each keeps its folder, its permissions and its own cleanup. */
export const AllLibrariesRow = ({ summaries, onOpened }: AllLibrariesRowProps) => {
    const { librarySettings, shownLibraries, showAll } = useLibraryContext();
    const openable = librarySettings.filter(({ isOpen }) => isOpen !== false);
    if (openable.length < 2) return null;
    const showsAll = shownLibraries.length === openable.length;
    const total = openable.reduce((sum, { path }) => sum + (summaries[path]?.count ?? 0), 0);
    return (
        <button onClick={() => { showAll(); onOpened(); }} aria-pressed={showsAll} className={clsx(ROW, 'w-full shrink-0 px-4 text-left bg-content/5 hover:bg-content/10')}>
            <span className="flex-1 min-w-0">
                <b className="flex items-center gap-2 font-display text-[15px] font-medium text-content"><Layers size={16} />All libraries</b>
                <small className="block text-[13px] text-soft tabular-nums">{countOf(total, 'package')} in {openable.length} libraries</small>
            </span>
            {showsAll && <span className="text-accent-text"><OpenNow /></span>}
        </button>
    );
};
