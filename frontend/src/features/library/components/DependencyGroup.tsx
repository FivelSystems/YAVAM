import { useMemo, useState } from 'react';
import { VarPackage } from '../../../types';
import { formatBytes } from '../../../utils/format';
import { DependencyRow, RowPrivacy } from './DependencyRow';
import { packageNameParts } from './packageNameParts';

const FILTER_FIELD_THRESHOLD = 8;

export interface DependencyGroupItem {
    pkg?: VarPackage;
    missingId?: string;
    targetId: string;
    /** Set when the item is not in the current library but exists in another. */
    external?: { libraryLabel: string; isEnabled: boolean };
}

interface DependencyGroupProps {
    title: string;
    items: DependencyGroupItem[];
    emptyMessage?: string;
    privacy: RowPrivacy;
    onItemClick: (targetId: string) => void;
    onItemContextMenu?: (pkg: VarPackage, e: React.MouseEvent) => void;
}

const searchableText = (item: DependencyGroupItem) => {
    const { name, creator } = packageNameParts(item);
    return `${creator}.${name} ${name.replace(/_/g, ' ')}`.toLowerCase();
};

export const DependencyGroup = ({ title, items, emptyMessage = 'No items.', privacy, onItemClick, onItemContextMenu }: DependencyGroupProps) => {
    const [filter, setFilter] = useState('');
    const totalSize = useMemo(() => items.reduce((sum, item) => sum + (item.pkg?.size || 0), 0), [items]);
    const hasFilterField = items.length > FILTER_FIELD_THRESHOLD;
    const text = hasFilterField ? filter.trim().toLowerCase() : '';
    const shown = useMemo(() => (text ? items.filter(item => searchableText(item).includes(text)) : items), [items, text]);

    return (
        <section aria-label={title} className="space-y-2">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-2">
                {title}
                {items.length > 0 && <span className="text-gray-400">{items.length}</span>}
                {totalSize > 0 && <span className="ml-auto font-normal normal-case tracking-normal">{formatBytes(totalSize)}</span>}
            </h3>
            {hasFilterField && (
                <input
                    value={filter}
                    onChange={e => setFilter(e.target.value)}
                    placeholder={`Filter ${items.length} packages`}
                    aria-label={`Filter ${title}`}
                    className="w-full h-11 md:h-9 px-3 rounded-lg bg-gray-800 border border-gray-700 text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
            )}
            {items.length === 0 && <p className="text-sm text-gray-500">{emptyMessage}</p>}
            {items.length > 0 && shown.length === 0 && <p className="text-sm text-gray-500">No matches.</p>}
            <div>
                {shown.map(item => (
                    <DependencyRow
                        key={item.targetId}
                        item={item}
                        privacy={privacy}
                        onClick={() => onItemClick(item.targetId)}
                        onContextMenu={onItemContextMenu}
                    />
                ))}
            </div>
        </section>
    );
};
