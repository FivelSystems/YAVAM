import clsx from 'clsx';
import { CheckSquare, Square, Trash2, X } from 'lucide-react';
import { formatBytes } from '../../utils/format';

interface MultiSelectBarProps {
    /** Packages currently selected, across all pages. */
    count: number;
    /** Total size of the selection, shown so a bulk delete is never a blind guess. */
    selectedBytes: number;
    /** Packages on the visible page, for the "select page" action. */
    pageCount: number;
    onSelectPage: () => void;
    onClear: () => void;
    onDelete: () => void;
    onExit: () => void;
}

/**
 * Action strip for multi-select mode. It sits above the grid (not in the
 * toolbar) so the destructive action stays next to the cards it affects.
 */
export const MultiSelectBar = ({
    count, selectedBytes, pageCount, onSelectPage, onClear, onDelete, onExit,
}: MultiSelectBarProps) => {
    const hasSelection = count > 0;

    return (
        <div
            role="toolbar"
            aria-label="Multi-select actions"
            className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 bg-blue-500/10 border-b border-blue-500/30 shrink-0 text-sm"
        >
            <span className={clsx("font-semibold", hasSelection ? "text-blue-300" : "text-gray-400")}>
                {count} selected
                {hasSelection && <span className="ml-2 font-normal text-gray-400">{formatBytes(selectedBytes)}</span>}
            </span>
            <span className="hidden md:inline text-xs text-gray-500">
                Click cards to select · Shift-click for a range · Esc to clear
            </span>

            <div className="ml-auto flex items-center gap-2">
                <button
                    onClick={onSelectPage}
                    disabled={pageCount === 0}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-gray-800 hover:bg-gray-700 disabled:opacity-40 disabled:hover:bg-gray-800 border border-gray-700 text-xs text-gray-300 hover:text-white transition-colors"
                    title="Select every package on this page"
                >
                    <Square size={13} />
                    Select page ({pageCount})
                </button>
                <button
                    onClick={onClear}
                    disabled={!hasSelection}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-gray-800 hover:bg-gray-700 disabled:opacity-40 disabled:hover:bg-gray-800 border border-gray-700 text-xs text-gray-300 hover:text-white transition-colors"
                    title="Clear the selection (Esc)"
                >
                    <X size={13} />
                    Clear
                </button>
                <button
                    onClick={onDelete}
                    disabled={!hasSelection}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:hover:bg-red-600 text-xs font-semibold text-white transition-colors"
                    title="Delete the selected packages (recycle bin)"
                >
                    <Trash2 size={13} />
                    Delete{hasSelection ? ` (${count})` : ''}
                </button>
                <button
                    onClick={onExit}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors"
                    title="Leave multi-select mode"
                >
                    <CheckSquare size={13} />
                    Done
                </button>
            </div>
        </div>
    );
};

export default MultiSelectBar;
