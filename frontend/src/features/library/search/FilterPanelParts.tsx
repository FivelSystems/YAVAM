import { ReactNode } from 'react';
import clsx from 'clsx';
import { Search } from 'lucide-react';
import { RatingStars } from '../../../components/ui/RatingStars';
import { buildQueryString, FieldName, fieldsOf, getRating, hasToken, parseSearchQuery, SearchScope, setRating, toggleToken } from '../../../utils/search';
import { FieldDefinition } from '../../../utils/search/fields';
import { termTone } from './SearchTerm';
import type { PanelParts } from './TermBar';

/** Creators and tags beyond this are found by typing. */
const COMMON_VALUES = 8;
const chipShape = 'h-9 md:h-7 px-2.5 inline-flex items-center gap-1.5 rounded-xl border text-sm md:text-[13px] font-bold transition-colors';

type FacetTone = 'normal' | 'warning' | 'error';

/** One value that can be filtered by, and how many packages have it. */
export interface Facet {
    field: FieldName;
    value: string;
    label: string;
    /** Absent when nobody knows, which is the case for most of the VaM Hub. */
    count?: number;
    /** Nobody can say yet how many there are. */
    isUnknown?: boolean;
    /** Colours the count when these packages have a problem or cannot be downloaded again for free. */
    tone?: FacetTone;
}

const countTone = (tone: Facet['tone']) =>
    tone === 'error' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-soft';

const Section = ({ title, fields, children }: { title: string; fields?: string; children: ReactNode }) => (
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
const FacetChips = ({ facets, query, setQuery, onContextMenu }: FacetChipsProps) => {
    const { tokens } = parseSearchQuery(query);
    return (
        <>
            {facets.map(facet => {
                const { field, value, label, count, isUnknown, tone } = facet;
                const isOn = hasToken(query, field, value);
                const exclusion = tokens.find(t => t.op === 'exclude' && t.field === field && t.value === value.toLowerCase());
                // A value that just emptied out stays while it is filtered by, or nothing here could switch it off (#53).
                if (count === 0 && !isOn && !exclusion) return null;
                return (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={isOn}
                        aria-label={`${exclusion ? 'Not ' : ''}${label}${isUnknown ? ', not known yet' : count === undefined ? '' : `, ${count.toLocaleString()}`}`}
                        title={`${exclusion ? '-' : ''}${field}:${value}`}
                        onClick={() => setQuery(exclusion ? buildQueryString(tokens.filter(t => t !== exclusion)) : toggleToken(query, field, value))}
                        onContextMenu={onContextMenu && count ? e => onContextMenu(e, facet) : undefined}
                        className={clsx(chipShape, isOn || exclusion ? termTone(!!exclusion) : 'bg-content/10 border-transparent text-content hover:bg-content/15')}
                    >
                        {exclusion && '− '}{label}
                        {isUnknown && <span aria-hidden="true" className="text-soft">?</span>}
                        {count !== undefined && <span className={clsx('tabular-nums', !isOn && !exclusion && countTone(tone))}>{count.toLocaleString()}</span>}
                    </button>
                );
            })}
        </>
    );
};

interface FieldProps extends FacetChipsProps, Pick<PanelParts, 'onTypeField'> {
    name: FieldName;
    definition: FieldDefinition;
    /** More values exist than the ones known here. */
    isOpenEnded: boolean;
}

/** Everything to press for one field, with a way to type other values. */
const FieldChips = ({ name, definition: { hasMany, typeLabel }, facets, isOpenEnded, onTypeField, ...rest }: FieldProps) => {
    const shown = hasMany ? facets.filter(({ value }, index) => index < COMMON_VALUES || hasToken(rest.query, name, value)) : facets;
    const more = typeLabel ?? (!hasMany ? null : isOpenEnded ? 'Type another…' : facets.length > COMMON_VALUES && `Type one of ${facets.length.toLocaleString()}…`);
    const rating = name === 'rating' ? getRating(rest.query) : 0;
    return (
        <>
            {name === 'rating' && <RatingStars value={rating} onChange={stars => rest.setQuery(setRating(rest.query, stars === rating ? 0 : stars))} />}
            <FacetChips facets={shown} {...rest} />
            {more && (
                <button type="button" onClick={() => onTypeField(name)} className={clsx(chipShape, 'border-line-strong text-accent-text hover:bg-content/10')}>
                    <Search size={12} /> {more}
                </button>
            )}
        </>
    );
};

interface FilterSectionsProps extends QueryProps, PanelParts, Pick<FacetChipsProps, 'onContextMenu'> {
    scope: SearchScope;
    facets: Partial<Record<FieldName, Facet[]>>;
}

/** Every field that can be searched by, ready to press. Built from the list of fields, so none can be missing. */
export const FilterSections = ({ scope, facets, foldedTerms, onTypeField, onContextMenu, ...edits }: FilterSectionsProps) => {
    const { tokens } = parseSearchQuery(edits.query);
    const isUseful = ({ name, definition }: { name: FieldName; definition: FieldDefinition }) =>
        name === 'rating' || definition.typeLabel || tokens.some(({ field }) => field === name) || facets[name]?.some(({ count }) => count !== 0);
    const sections = new Map<string, { name: FieldName; definition: FieldDefinition }[]>();
    for (const field of fieldsOf(scope).filter(isUseful)) sections.set(field.definition.title, [...(sections.get(field.definition.title) ?? []), field]);
    return (
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar grid content-start gap-4 p-5">
            {foldedTerms && <Section title="Also in use">{foldedTerms}</Section>}
            {[...sections].map(([title, fields]) => (
                <Section key={title} title={title} fields={fields.map(({ name }) => `${name}:`).join(' ')}>
                    {fields.map(field => <FieldChips key={field.name} {...field} facets={facets[field.name] ?? []} isOpenEnded={scope === 'online'} onTypeField={onTypeField} onContextMenu={onContextMenu} {...edits} />)}
                </Section>
            ))}
        </div>
    );
};
