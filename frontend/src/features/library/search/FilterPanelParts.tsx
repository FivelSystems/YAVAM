import { ReactNode } from 'react';
import clsx from 'clsx';
import { Search } from 'lucide-react';
import { buildQueryString, hasToken, parseSearchQuery, TokenField, toggleToken } from '../../../utils/search';
import { termTone } from './SearchTerm';

/** Creators and tags beyond this are found by typing. */
const COMMON_VALUES = 8;
const chipShape = 'h-9 md:h-7 px-2.5 inline-flex items-center gap-1.5 rounded-xl border text-sm md:text-[13px] font-bold transition-colors';

type FacetTone = 'normal' | 'warning' | 'error';

/** One value that can be filtered by, and how many packages have it. */
export interface Facet {
    field: TokenField;
    value: string;
    label: string;
    /** Absent when nobody knows, which is the case for most of the VaM Hub. */
    count?: number;
    /** Colours the count when these packages have a problem or cannot be downloaded again for free. */
    tone?: FacetTone;
}

const countTone = (tone: Facet['tone']) =>
    tone === 'error' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-soft';

export const PANEL_CLASS = 'flex-1 min-h-0 overflow-y-auto custom-scrollbar grid content-start gap-4 p-5';

export const Section = ({ title, fields, children }: { title: string; fields?: string; children: ReactNode }) => (
    <section aria-label={title} className="grid gap-2 md:grid-cols-[88px_minmax(0,1fr)] md:gap-3">
        <h3 className="max-md:flex items-baseline gap-2 md:pt-0.5 text-[15px] font-medium text-content">
            {title}
            {fields && <code className="block text-[11px] leading-4 font-normal text-muted">{fields}</code>}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </section>
);

interface QueryProps {
    query: string;
    setQuery: (query: string) => void;
}

interface FacetChipsProps extends QueryProps {
    facets: Facet[];
    onContextMenu?: (e: React.MouseEvent, facet: Facet) => void;
}

/** Values to press. Each one only writes its term into the search bar. */
export const FacetChips = ({ facets, query, setQuery, onContextMenu }: FacetChipsProps) => {
    const { tokens } = parseSearchQuery(query);
    return (
        <>
            {facets.map(facet => {
                const { field, value, label, count, tone } = facet;
                const isOn = hasToken(query, field, value);
                const exclusion = tokens.find(t => t.op === 'exclude' && t.field === field && t.value === value.toLowerCase());
                // A value that just emptied out stays while it is filtered by, or nothing here could switch it off (#53).
                if (count === 0 && !isOn && !exclusion) return null;
                return (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={isOn}
                        aria-label={`${exclusion ? 'Not ' : ''}${label}${count === undefined ? '' : `, ${count.toLocaleString()}`}`}
                        title={`${exclusion ? '-' : ''}${field}:${value}`}
                        onClick={() => setQuery(exclusion ? buildQueryString(tokens.filter(t => t !== exclusion)) : toggleToken(query, field, value))}
                        onContextMenu={onContextMenu && count ? e => onContextMenu(e, facet) : undefined}
                        className={clsx(chipShape, isOn || exclusion ? termTone(!!exclusion) : 'bg-content/10 border-transparent text-content hover:bg-content/15')}
                    >
                        {exclusion && '− '}{label}
                        {count !== undefined && <span className={clsx('tabular-nums', !isOn && !exclusion && countTone(tone))}>{count.toLocaleString()}</span>}
                    </button>
                );
            })}
        </>
    );
};

/** The most common values, with a way to type any other. */
export const CommonChips = ({ facets, typeLabel, onTypeField, ...rest }: FacetChipsProps & { typeLabel?: string; onTypeField: (field: TokenField) => void }) => (
    <>
        <FacetChips {...rest} facets={facets.filter((facet, index) => index < COMMON_VALUES || hasToken(rest.query, facet.field, facet.value))} />
        {(typeLabel || facets.length > COMMON_VALUES) && (
            <button type="button" onClick={() => onTypeField(facets[0].field)} className={clsx(chipShape, 'border-line-strong text-accent-text hover:bg-content/10')}>
                <Search size={12} /> {typeLabel ?? `Type one of ${facets.length.toLocaleString()}…`}
            </button>
        )}
    </>
);
