import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { ITEMS_PER_PAGE_OPTIONS, clampItemsPerPage } from '../../utils/pagination';

interface PageSizeSelectProps {
    /** Current page size. */
    value: number;
    onChange: (value: number) => void;
    /** Presets to offer; a stored custom value outside this list is added automatically. */
    options?: number[];
    className?: string;
}

/**
 * Quick page-size switch for the library toolbar. Settings → Application keeps
 * the free-form field; this is the in-context control next to the package count,
 * and the only one reachable while the grid fits on a single page.
 */
export const PageSizeSelect = ({ value, onChange, options = ITEMS_PER_PAGE_OPTIONS, className }: PageSizeSelectProps) => {
    const sizes = options.includes(value) ? options : [...options, value].sort((a, b) => a - b);

    return (
        <label className={clsx('flex items-center gap-1.5 text-xs text-gray-400 whitespace-nowrap', className)}>
            <span className="hidden sm:inline">Per page</span>
            <span className="relative">
                <select
                    value={value}
                    onChange={(e) => onChange(clampItemsPerPage(parseInt(e.target.value, 10)))}
                    aria-label="Packages per page"
                    title="Packages shown per page"
                    className="appearance-none bg-gray-900 border border-gray-700/60 hover:border-gray-600 rounded-md pl-2 pr-6 py-1.5 text-xs text-gray-200 cursor-pointer focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                >
                    {sizes.map(size => (
                        <option key={size} value={size}>{size}</option>
                    ))}
                </select>
                <ChevronDown size={12} aria-hidden className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-500" />
            </span>
        </label>
    );
};

export default PageSizeSelect;
