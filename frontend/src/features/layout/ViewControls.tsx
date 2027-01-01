import clsx from 'clsx';
import { LayoutGrid, List } from 'lucide-react';

const GRID_SIZE_PX = { min: 100, max: 300, step: 10 };

export interface ViewSettings {
    viewMode: 'grid' | 'list';
    setViewMode: (mode: 'grid' | 'list') => void;
    gridSize: number;
    setGridSize: (size: number) => void;
}

/** Grid or list. The size of the images can be changed on wide screens. */
export const ViewControls = ({ viewMode, setViewMode, gridSize, setGridSize }: ViewSettings) => (
    <>
        <div role="group" aria-label="View" className="shrink-0 flex items-center gap-0.5 bg-content/10 p-1 rounded-xl">
            {([['grid', 'Grid view', LayoutGrid], ['list', 'List view', List]] as const).map(([mode, label, Icon]) => (
                <button
                    key={mode}
                    onClick={() => setViewMode(mode)}
                    aria-pressed={viewMode === mode}
                    aria-label={label}
                    title={label}
                    className={clsx('px-2.5 h-8 rounded-lg transition-colors', viewMode === mode ? 'bg-accent text-accent-ink' : 'text-soft hover:text-content')}
                >
                    <Icon size={17} />
                </button>
            ))}
        </div>
        {viewMode === 'grid' && (
            <input
                type="range"
                {...GRID_SIZE_PX}
                value={gridSize}
                onChange={e => setGridSize(Number(e.target.value))}
                aria-label="Image size"
                title="Image size"
                className="hidden min-[1280px]:block w-24 cursor-pointer"
            />
        )}
    </>
);
