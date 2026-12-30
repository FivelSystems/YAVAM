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
            <div className={clsx('flex items-center group px-2 py-1.5 rounded hover:bg-gray-700 overflow-hidden select-none border', isActive ? 'bg-blue-600/10 border-blue-600/20' : 'border-transparent')}>
                <div
                    onPointerDown={(e) => controls.start(e)}
                    className="mr-2 cursor-grab text-gray-500 hover:text-gray-200 active:cursor-grabbing p-0.5 rounded touch-none flex items-center justify-center shrink-0"
                >
                    <GripVertical size={14} />
                </div>

                <button onClick={onSelect} aria-current={isActive || undefined} className="flex-1 min-w-0 text-left">
                    <span className={clsx('text-sm font-medium flex justify-between items-center', isActive ? 'text-blue-400' : 'text-gray-300')}>
                        <span className="truncate">{name}</span>
                        {count !== undefined && <span className="text-[10px] bg-gray-900/50 text-gray-400 px-1.5 rounded-full ml-1">{count.toLocaleString()}</span>}
                    </span>
                    <span className="block text-[10px] text-gray-500 truncate" title={path}>{path}</span>
                </button>

                <button
                    onClick={onRemove}
                    className="p-1.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all shrink-0"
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
                <div className="border-t border-gray-700/50 mt-1 pt-1 px-1 pb-1">
                    <button
                        onClick={() => { browseAndAdd(); onDone(); }}
                        className="w-full px-2 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 text-blue-400 rounded transition-colors flex items-center justify-center gap-1.5"
                    >
                        <Layers size={12} /> Add Library
                    </button>
                </div>
            )}
        </>
    );
};
