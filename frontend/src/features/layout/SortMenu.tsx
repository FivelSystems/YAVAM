import { useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowDownWideNarrow, ArrowDownZA, ArrowUpAZ, ArrowUpDown, ArrowUpNarrowWide, Calendar, Check, LucideIcon } from 'lucide-react';
import { Popover } from '../../components/ui/Popover';
import { useFilterContext } from '../../context/FilterContext';

const SORT_OPTIONS: { id: string; label: string; Icon: LucideIcon }[] = [
    { id: 'name-asc', label: 'Name, A to Z', Icon: ArrowUpAZ },
    { id: 'name-desc', label: 'Name, Z to A', Icon: ArrowDownZA },
    { id: 'date-newest', label: 'Newest first', Icon: Calendar },
    { id: 'date-oldest', label: 'Oldest first', Icon: Calendar },
    { id: 'size-desc', label: 'Largest first', Icon: ArrowDownWideNarrow },
    { id: 'size-asc', label: 'Smallest first', Icon: ArrowUpNarrowWide },
];

export const SortMenu = () => {
    const { sortMode, handleSortChange } = useFilterContext();
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const current = SORT_OPTIONS.find(option => option.id === sortMode)?.label ?? 'Sort';

    return (
        <div className="relative shrink-0">
            <button
                ref={triggerRef}
                onClick={() => setIsOpen(!isOpen)}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={`Sort, now ${current}`}
                title={`Sort: ${current}`}
                className="h-10 px-3.5 inline-flex items-center gap-2 rounded-xl font-display font-medium text-sm text-soft hover:text-content hover:bg-content/10 transition-colors"
            >
                <ArrowUpDown size={17} />
                <span className="hidden min-[1280px]:inline whitespace-nowrap">{current}</span>
            </button>
            <Popover isOpen={isOpen} title="Sort" onClose={() => setIsOpen(false)} triggerRef={triggerRef} align="right" className="w-52">
                <div className="p-2 max-md:pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
                    {SORT_OPTIONS.map(({ id, label, Icon }) => (
                        <button
                            key={id}
                            aria-pressed={sortMode === id}
                            onClick={() => { handleSortChange(id); setIsOpen(false); }}
                            className={clsx(
                                'w-full h-12 md:h-9 px-3 flex items-center gap-2.5 rounded-lg text-sm font-semibold text-left transition-colors',
                                sortMode === id ? 'text-accent-text bg-accent/15' : 'text-soft hover:bg-content/10 hover:text-content',
                            )}
                        >
                            <Icon size={15} />
                            <span className="flex-1">{label}</span>
                            {sortMode === id && <Check size={15} />}
                        </button>
                    ))}
                </div>
            </Popover>
        </div>
    );
};
