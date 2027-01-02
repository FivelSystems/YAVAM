import { ReactNode, useMemo, useState } from 'react';
import { VarPackage } from '../../../types';
import { formatBytes } from '../../../utils/format';
import { DependencyRow } from './DependencyRow';
import { packageNameParts } from './packageNameParts';
import { RowPrivacy } from './RelationRow';

const FILTER_FIELD_THRESHOLD = 8;

export interface DependencyGroupItem {
    pkg?: VarPackage;
    missingId?: string;
    targetId: string;
    /** No library has it. Otherwise only this library is known to lack it. */
    isNowhere?: boolean;
    /** Set when the item is not in the current library but exists in another. */
    external?: { libraryLabel: string; isEnabled: boolean };
}

interface DependencyGroupProps {
    title: string;
    items: DependencyGroupItem[];
    emptyMessage?: string;
    /** Comes before the packages, with how many entries it adds. */
    lead?: { count: number; content: ReactNode };
    privacy: RowPrivacy;
    onItemClick: (targetId: string) => void;
    onItemContextMenu?: (pkg: VarPackage, e: React.MouseEvent) => void;
}

const searchableText = (item: DependencyGroupItem) => {
    const { name, creator } = packageNameParts(item);
    return `${creator}.${name} ${name.replace(/_/g, ' ')}`.toLowerCase();
};

export const DependencyGroup = ({ title, items, emptyMessage = 'No items.', lead, privacy, onItemClick, onItemContextMenu }: DependencyGroupProps) => {
    const [filter, setFilter] = useState('');
    const totalSize = useMemo(() => items.reduce((sum, item) => sum + (item.pkg?.size || 0), 0), [items]);
    const hasFilterField = items.length > FILTER_FIELD_THRESHOLD;
    const text = hasFilterField ? filter.trim().toLowerCase() : '';
    const shown = useMemo(() => (text ? items.filter(item => searchableText(item).includes(text)) : items), [items, text]);

    return (
        <section aria-label={title} className="space-y-2">
            <h3 className="text-[15px] font-medium flex items-baseline gap-2">
                {title}
                {items.length + (lead?.count ?? 0) > 0 && <span className="text-muted">{items.length + (lead?.count ?? 0)}</span>}
                {totalSize > 0 && <span className="ml-auto font-sans text-xs text-muted">{formatBytes(totalSize)}</span>}
            </h3>
            {hasFilterField && (
                <input
                    value={filter}
                    onChange={e => setFilter(e.target.value)}
                    placeholder={`Filter ${items.length} packages`}
                    aria-label={`Filter ${title}`}
                    className="w-full h-11 md:h-10 px-4 rounded-xl bg-content/10 text-sm text-content placeholder-muted focus:outline-none focus:ring-2 focus:ring-inset focus:ring-accent"
                />
            )}
            {lead?.content}
            {items.length === 0 && !lead && <p className="text-sm text-muted">{emptyMessage}</p>}
            {items.length > 0 && shown.length === 0 && <p className="text-sm text-muted">No matches.</p>}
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
