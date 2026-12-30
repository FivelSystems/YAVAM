import { useState } from 'react';
import clsx from 'clsx';
import { Check, Heart, Search } from 'lucide-react';
import { useFilterContext } from '../../context/FilterContext';
import { getRating, hasToken, setRating, toggleToken, TokenField } from '../../utils/search';
import { Button } from '../../components/ui/Button';
import { RatingStars } from '../../components/ui/RatingStars';
import { Toggle } from '../../components/ui/Toggle';
import { FacetOption, usePackageFacets } from './packageFacets';
import { SidebarGroupType } from './SidebarGroupMenu';

const COLLAPSED_CREATOR_ROWS = 6;

export type FacetMenuHandler = (e: React.MouseEvent, groupType: SidebarGroupType, key: string) => void;

const countTone = (tone: FacetOption['tone']) =>
    tone === 'error' ? 'text-red-400' : tone === 'warning' ? 'text-yellow-400' : 'text-gray-500';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section aria-label={title}>
        <h3 className="mb-2 text-xs font-semibold text-gray-500 uppercase tracking-wider">{title}</h3>
        {children}
    </section>
);

interface FacetProps {
    field: TokenField;
    options: FacetOption[];
    onOptionContextMenu?: (e: React.MouseEvent, value: string) => void;
}

const FacetChips = ({ field, options, onOptionContextMenu }: FacetProps) => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    // A value that just emptied out stays while it is filtered by, or nothing here could switch it off (#53).
    const shown = options.filter(option => option.count > 0 || hasToken(searchQuery, field, option.value));
    return (
        <div className="flex flex-wrap gap-1.5">
            {shown.map(({ value, label, count, tone, title }) => {
                const isOn = hasToken(searchQuery, field, value);
                return (
                    <button
                        key={value}
                        aria-pressed={isOn}
                        title={title}
                        onClick={() => setSearchQuery(toggleToken(searchQuery, field, value))}
                        onContextMenu={onOptionContextMenu && (e => onOptionContextMenu(e, value))}
                        className={clsx(
                            'h-9 md:h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border text-sm transition-colors',
                            isOn ? 'bg-blue-600 border-blue-500 text-white' : 'bg-gray-900/40 border-gray-700 text-gray-300 hover:bg-gray-700 hover:text-white',
                        )}
                    >
                        {label}
                        <span className={clsx('text-xs tabular-nums', isOn ? 'text-blue-100' : countTone(tone))}>{count.toLocaleString()}</span>
                    </button>
                );
            })}
        </div>
    );
};

const CreatorList = ({ options, onOptionContextMenu }: Omit<FacetProps, 'field'>) => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    const [text, setText] = useState('');
    const [isExpanded, setIsExpanded] = useState(false);
    const matching = options.filter(option => option.label.toLowerCase().includes(text.trim().toLowerCase()));
    const shown = isExpanded ? matching : matching.slice(0, COLLAPSED_CREATOR_ROWS);

    return (
        <>
            <div className="flex items-center gap-2 mb-1.5 px-3 h-10 md:h-9 bg-gray-900/60 border border-gray-700 rounded-lg focus-within:border-blue-500/60">
                <Search size={14} className="text-gray-500 shrink-0" />
                <input
                    value={text}
                    onChange={e => setText(e.target.value)}
                    placeholder="Find a creator"
                    aria-label="Find a creator"
                    autoComplete="off"
                    spellCheck={false}
                    className="flex-1 min-w-0 bg-transparent outline-none text-sm text-gray-200 placeholder-gray-500"
                />
            </div>
            <div className={clsx(isExpanded && 'max-h-72 overflow-y-auto custom-scrollbar')}>
                {shown.map(({ value, label, count, tone }) => {
                    const isOn = hasToken(searchQuery, 'creator', value);
                    return (
                        <button
                            key={value}
                            aria-pressed={isOn}
                            onClick={() => setSearchQuery(toggleToken(searchQuery, 'creator', value))}
                            onContextMenu={onOptionContextMenu && (e => onOptionContextMenu(e, value))}
                            className={clsx(
                                'w-full h-10 md:h-8 px-2 flex items-center gap-2.5 rounded text-sm text-left transition-colors',
                                isOn ? 'text-blue-300 bg-blue-600/15' : 'text-gray-300 hover:bg-gray-700 hover:text-white',
                            )}
                        >
                            <span className={clsx('w-4 h-4 grid place-items-center rounded border shrink-0', isOn ? 'bg-blue-500 border-blue-500' : 'border-gray-600')}>
                                {isOn && <Check size={12} className="text-white" />}
                            </span>
                            <span className="flex-1 truncate">{label}</span>
                            <span className={clsx('text-xs tabular-nums', countTone(tone))}>{count.toLocaleString()}</span>
                        </button>
                    );
                })}
                {matching.length === 0 && <p className="px-2 py-2 text-sm text-gray-500">No creator matches.</p>}
            </div>
            {!isExpanded && matching.length > COLLAPSED_CREATOR_ROWS && (
                <button onClick={() => setIsExpanded(true)} className="mt-1 px-2 py-1 text-sm text-blue-400 hover:text-blue-300">
                    Show all {matching.length.toLocaleString()}
                </button>
            )}
        </>
    );
};

/**
 * Every filter in one place. Composes the same tokenised query as the search
 * box: values of one group add up, different groups narrow each other down.
 */
export const FilterPanel = ({ onFacetContextMenu, onClose }: { onFacetContextMenu: FacetMenuHandler; onClose: () => void }) => {
    const { searchQuery, setSearchQuery, filteredPkgs } = useFilterContext();
    const { statuses, categories, creators, licenses } = usePackageFacets();
    const rating = getRating(searchQuery);
    const isFavoriteOn = hasToken(searchQuery, 'favorite', 'true');

    return (
        <>
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-5">
                <Section title="Status">
                    <FacetChips field="status" options={statuses} onOptionContextMenu={(e, value) => onFacetContextMenu(e, 'status', value)} />
                </Section>
                <Section title="Category">
                    <FacetChips field="type" options={categories} onOptionContextMenu={(e, value) => onFacetContextMenu(e, 'type', value)} />
                </Section>
                <Section title="Creator">
                    <CreatorList options={creators} onOptionContextMenu={(e, value) => onFacetContextMenu(e, 'creator', value)} />
                </Section>
                <Section title="Yours">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <RatingStars value={rating} onChange={n => setSearchQuery(setRating(searchQuery, n === rating ? 0 : n))} showClearButton />
                        <Toggle
                            size="sm"
                            checked={isFavoriteOn}
                            onChange={() => setSearchQuery(toggleToken(searchQuery, 'favorite', 'true'))}
                            icon={<Heart size={16} className={clsx(isFavoriteOn ? 'fill-pink-400 text-pink-400' : 'text-gray-400')} />}
                            label="Only favourites"
                        />
                    </div>
                </Section>
                <Section title="License">
                    <FacetChips field="license" options={licenses} />
                </Section>
            </div>
            <footer className="shrink-0 flex gap-2 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-gray-700">
                <Button variant="secondary" onClick={() => setSearchQuery('')} disabled={!searchQuery.trim()} className="md:flex-1">Clear</Button>
                {/* Only a sheet hides the packages; beside the desktop panel they update live. */}
                <Button variant="primary" onClick={onClose} className="flex-1 md:hidden">
                    Show {filteredPkgs.length.toLocaleString()} {filteredPkgs.length === 1 ? 'package' : 'packages'}
                </Button>
            </footer>
        </>
    );
};
