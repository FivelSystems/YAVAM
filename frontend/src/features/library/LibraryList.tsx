import clsx from 'clsx';
import { Reorder, useDragControls } from 'framer-motion';
import { GripVertical, Layers, Trash2 } from 'lucide-react';
import { useLibraryContext } from '../../context/LibraryContext';
import { useLibraryCounts } from '../../hooks/useLibraryCounts';
import { libraryName } from '../../utils/libraryName';

interface LibraryRowProps {
    path: string;
    isActive: boolean;
    count?: number;
    onSelect: () => void;
    onRemove: () => void;
}

const LibraryRow = ({ path, isActive, count, onSelect, onRemove }: LibraryRowProps) => {
    const controls = useDragControls();
    const name = libraryName(path);
    return (
        <Reorder.Item value={path} dragListener={false} dragControls={controls} className="relative" layout>
            <div className={clsx('flex items-center group px-2 py-1.5 rounded hover:bg-raised overflow-hidden select-none border', isActive ? 'bg-accent/10 border-accent/20' : 'border-transparent')}>
                <div
                    onPointerDown={(e) => controls.start(e)}
                    className="mr-2 cursor-grab text-muted hover:text-content active:cursor-grabbing p-0.5 rounded touch-none flex items-center justify-center shrink-0"
                >
                    <GripVertical size={14} />
                </div>

                <button onClick={onSelect} aria-current={isActive || undefined} className="flex-1 min-w-0 text-left">
                    <span className={clsx('text-sm font-medium flex justify-between items-center', isActive ? 'text-accent-text' : 'text-soft')}>
                        <span className="truncate">{name}</span>
                        {count !== undefined && <span className="text-[10px] bg-canvas/50 text-soft px-1.5 rounded-full ml-1">{count.toLocaleString()}</span>}
                    </span>
                    <span className="block text-[10px] text-muted truncate" title={path}>{path}</span>
                </button>

                <button
                    onClick={onRemove}
                    className="p-1.5 text-muted hover:text-danger opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all shrink-0"
                    title="Remove Library"
                    aria-label={`Remove ${name}`}
                >
                    <Trash2 size={14} />
                </button>
            </div>
        </Reorder.Item>
    );
};

/** Every configured library: switch, reorder, remove and add. `onDone` runs after a choice that should close the list. */
export const LibraryList = ({ onDone }: { onDone: () => void }) => {
    const { libraries, activeLibIndex, selectLibrary, removeLibrary, reorderLibraries, browseAndAdd } = useLibraryContext();
    const counts = useLibraryCounts(libraries);
    // Only the host can browse for a folder.
    // @ts-ignore
    const canAddLibrary = Boolean(window.go);

    return (
        <>
            <Reorder.Group axis="y" values={libraries} onReorder={reorderLibraries} className="flex flex-col gap-0.5 px-1" layoutScroll>
                {libraries.map((path, index) => (
                    <LibraryRow
                        key={path}
                        path={path}
                        isActive={index === activeLibIndex}
                        count={counts[path]}
                        onSelect={() => { selectLibrary(index); onDone(); }}
                        onRemove={() => removeLibrary(path)}
                    />
                ))}
            </Reorder.Group>
            {canAddLibrary && (
                <div className="border-t border-line/50 mt-1 pt-1 px-1 pb-1">
                    <button
                        onClick={() => { browseAndAdd(); onDone(); }}
                        className="w-full px-2 py-1.5 text-xs bg-raised hover:bg-float text-accent-text rounded transition-colors flex items-center justify-center gap-1.5"
                    >
                        <Layers size={12} /> Add Library
                    </button>
                </div>
            )}
        </>
    );
};
