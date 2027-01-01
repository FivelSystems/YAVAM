import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Loader2, Search as SearchIcon, X } from 'lucide-react';
import { parseSearchQuery } from '../../../utils/search';
import { CATEGORIES } from '../../library/categories';
import { termTone } from '../../library/search/SearchTerm';
import { Search, useDiscover } from '../DiscoverContext';

/** Every search goes to the VaM Hub, so it waits until the typing pauses. */
const TYPING_PAUSE_MS = 500;

type TermField = 'creator' | 'tag' | 'type';
const isTermField = (field: string): field is TermField => field === 'creator' || field === 'tag' || field === 'type';

/** Takes `creator:`, `tag:` and `type:` out of the text. Only categories can be several. */
export const readTyped = (typed: string): Partial<Search> => {
    const { tokens } = parseSearchQuery(typed);
    const found: Partial<Search> = { text: tokens.filter(({ field }) => !isTermField(field)).map(({ raw }) => raw.replace(/"/g, '')).join(' ') };
    for (const { field, raw, value } of tokens) {
        if (!isTermField(field) || !value) continue;
        const written = raw.slice(raw.indexOf(':') + 1).replace(/"/g, '');
        if (field === 'type') found.types = [...found.types ?? [], CATEGORIES.find(({ type }) => type.toLowerCase() === value)?.type ?? written];
        else found[field] = written;
    }
    return found;
};

const Term = ({ field, value, onRemove }: { field: string; value: string; onRemove: () => void }) => (
    <span className={clsx('h-8 md:h-7 max-w-[45%] inline-flex items-center pl-2 rounded-lg border text-xs font-bold whitespace-nowrap', termTone(false))}>
        <span className="font-semibold">{field}:</span>
        <span className="truncate">{value}</span>
        <button type="button" onClick={onRemove} aria-label={`Remove ${field}:${value}`} title="Remove" className="h-full px-1.5 opacity-70 hover:opacity-100"><X size={12} /></button>
    </span>
);

/** Searches the VaM Hub. Words are looked for in titles, creators, descriptions and tags. */
export const OnlineSearchBar = ({ total, isLoading }: { total: number | null; isLoading: boolean }) => {
    const { search, change } = useDiscover();
    const [draft, setDraft] = useState(search.text);
    const sent = useRef(search.text);

    useEffect(() => {
        if (search.text === sent.current) return;
        sent.current = search.text;
        setDraft(search.text);
    }, [search.text]);

    const send = (typed: string) => {
        const found = readTyped(typed);
        sent.current = found.text ?? '';
        setDraft(sent.current);
        change(found.types ? { ...found, types: [...new Set([...search.types, ...found.types])] } : found);
    };
    const latestSend = useRef(send);
    latestSend.current = send;

    useEffect(() => {
        // An unfinished term, such as "creator:so", is sent with Enter or a space.
        if (draft.trim() === sent.current || /\w+:\S*$/.test(draft)) return;
        const timer = setTimeout(() => latestSend.current(draft), TYPING_PAUSE_MS);
        return () => clearTimeout(timer);
    }, [draft]);

    const terms = [
        ...(['creator', 'tag'] as const).filter(field => search[field]).map(field => ({ field, value: search[field], remove: () => change({ [field]: '' }) })),
        ...search.types.map(type => ({ field: 'type', value: type, remove: () => change({ types: search.types.filter(other => other !== type) }) })),
    ];
    return (
        <div className="relative min-w-0 flex-1 md:flex-[6_1_420px] md:max-w-[900px] flex items-center gap-2 h-[46px] pl-4 pr-1.5 bg-raised/80 rounded-pill focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent">
            {isLoading ? <Loader2 size={18} className="shrink-0 animate-spin text-accent-text" /> : <SearchIcon size={18} className="shrink-0 text-soft" />}
            {terms.length > 0 && <div className="min-w-0 flex items-center gap-1.5 overflow-hidden">{terms.map(({ field, value, remove }) => <Term key={`${field}:${value}`} field={field} value={value} onRemove={remove} />)}</div>}
            <input
                type="text"
                className="flex-1 min-w-[40px] h-full bg-transparent outline-none text-sm text-ellipsis placeholder-muted text-content"
                placeholder={terms.length > 0 ? 'Add more' : 'Search the VaM Hub'}
                aria-label="Search the VaM Hub"
                value={draft}
                onChange={e => (/\w+:\S+\s$/.test(e.target.value) ? send(e.target.value) : setDraft(e.target.value))}
                onKeyDown={e => {
                    if (e.key === 'Enter') send(draft);
                    if (e.key === 'Escape') send('');
                    if (e.key === 'Backspace' && !draft && terms.length > 0) terms[terms.length - 1].remove();
                }}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
            />
            {total !== null && <span aria-live="polite" className="hidden min-[900px]:inline shrink-0 pr-2 text-xs text-soft whitespace-nowrap tabular-nums">{total.toLocaleString()} found</span>}
            {(terms.length > 0 || draft) && (
                <button type="button" onClick={() => { send(''); change({ creator: '', tag: '', types: [] }); }} aria-label="Clear search" title="Clear search" className="p-1.5 rounded-full text-soft hover:text-content hover:bg-content/10 transition-colors shrink-0"><X size={15} /></button>
            )}
        </div>
    );
};
