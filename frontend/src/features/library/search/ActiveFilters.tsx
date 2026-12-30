import clsx from 'clsx';
import { X } from 'lucide-react';
import { useFilterContext } from '../../../context/FilterContext';
import { usePackageContext } from '../../../context/PackageContext';
import { VarPackage } from '../../../types';
import { buildQueryString, parseSearchQuery, SearchToken } from '../../../utils/search';
import { hasCategoryShortcut } from '../categories';
import { statusLabel } from '../packageFacets';

/** Token values are lower-cased, so the original spelling comes from a package that has it. */
const originalSpelling = (packages: VarPackage[], token: SearchToken): string | undefined => {
    if (token.field === 'creator') return packages.find(p => p.meta.creator?.toLowerCase() === token.value)?.meta.creator;
    if (token.field === 'type') return packages.find(p => p.type?.toLowerCase() === token.value)?.type;
    return undefined;
};

const describe = (packages: VarPackage[], token: SearchToken): string => {
    switch (token.field) {
        case 'status': return statusLabel(token.value) ?? token.value;
        case 'favorite': return token.value === 'false' ? 'Not favourites' : 'Favourites';
        case 'rating': return `${token.value} ${token.value === '1' ? 'star' : 'stars'}`;
        case 'creator':
        case 'type': return originalSpelling(packages, token) ?? token.value;
        default: return `${token.field}: ${token.value}`;
    }
};

/** One removable chip per filter. Absent without filters, so it takes no room. */
export const ActiveFilters = () => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    const { packages } = usePackageContext();
    const tokens = parseSearchQuery(searchQuery).tokens;
    // A category with a shortcut is already highlighted there.
    const shown = tokens.filter(t => t.field !== 'text' && !(t.field === 'type' && t.op === 'require' && hasCategoryShortcut(t.value)));
    if (shown.length === 0) return null;

    return (
        <div role="group" aria-label="Active filters" className="flex md:flex-wrap items-center gap-1.5 px-3 md:px-4 pb-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {shown.map(token => {
                const isExcluded = token.op === 'exclude';
                const label = `${isExcluded ? 'Not ' : ''}${describe(packages, token)}`;
                return (
                    <button
                        key={token.raw}
                        onClick={() => setSearchQuery(buildQueryString(tokens.filter(t => t.raw !== token.raw)))}
                        aria-label={`Remove filter ${label}`}
                        title={token.raw}
                        className={clsx(
                            'h-8 md:h-7 max-w-[16rem] shrink-0 pl-2.5 pr-1.5 inline-flex items-center gap-1 rounded-md border text-xs font-medium transition-colors',
                            isExcluded ? 'bg-red-500/15 text-red-300 border-red-500/30 hover:bg-red-500/25' : 'bg-blue-500/15 text-blue-300 border-blue-500/30 hover:bg-blue-500/25',
                        )}
                    >
                        <span className="truncate">{label}</span>
                        <X size={12} className="shrink-0" />
                    </button>
                );
            })}
            {tokens.length > 1 && (
                <button onClick={() => setSearchQuery('')} className="h-8 md:h-7 px-2 shrink-0 text-xs text-gray-400 hover:text-white">Clear all</button>
            )}
        </div>
    );
};
