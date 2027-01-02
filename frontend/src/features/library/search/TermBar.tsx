import { ReactNode, RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { useKeybindSubscription } from '../../../context/KeybindContext';
import { useDismissOnOutsideInteraction } from '../../../hooks/useDismissOnOutsideInteraction';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { buildQueryString, invertToken, parseSearchQuery, SearchToken, TokenField } from '../../../utils/search';
import { definitionOf } from '../../../utils/search/fields';
import { currentChunk, DraftSuggestion, isUnfinished, SearchVocabulary, suggestForDraft, withOpenQuotes, withoutEnd } from '../../../utils/search/suggest';
import { FoldedTerms, SearchTerm, TermRuler, useFoldedCount } from './SearchTerm';

const SURFACE_GAP_PX = 8;

/** What a screen gives the bar: its query, and what can be searched for there. */
export interface SearchSource {
    query: string;
    setQuery: (query: string) => void;
    vocab: SearchVocabulary;
    /** What is searched, for example "packages". */
    label: string;
    placeholder: string;
    /** How much there is, next to the words. */
    resultCount: string;
    /** On the button that closes the filters on a phone. */
    showLabel: string;
    /** How many packages have a suggested value. Absent when nobody knows. */
    countOf?: (term: string) => number | undefined;
    /** A term that is still being typed is kept back, because every query goes out to a server. */
    waitsForTerms?: boolean;
    isBusy?: boolean;
}

interface TermBarProps {
    source: SearchSource;
    inputRef: RefObject<HTMLInputElement>;
    renderPanel: (parts: PanelParts) => ReactNode;
    onFiltersContextMenu?: (e: React.MouseEvent) => void;
    /** Menus that belong to the bar. */
    children?: ReactNode;
}

export interface PanelParts {
    /** Terms that did not fit in the bar. */
    foldedTerms: ReactNode;
    /** Puts `field:` into the bar, to type the rest. */
    onTypeField: (field: TokenField) => void;
}

/**
 * The only filter engine, in the library and in Discover. Terms are typed, picked from the suggestions or picked
 * from the filter panel, and always end up in the bar. Suggestions and panel
 * share one surface below it and are never open together.
 */
export const TermBar = ({ source, inputRef, renderPanel, onFiltersContextMenu, children }: TermBarProps) => {
    const { query: searchQuery, setQuery: setSearchQuery, vocab, countOf, waitsForTerms } = source;
    const isPhone = useIsPhone();

    /** A field this screen does not have is an ordinary word. */
    const isTerm = ({ field, value }: SearchToken) => !!value && field !== 'text' && definitionOf(field, vocab.scope) !== null;
    const isStructuredToken = (chunk: string) => parseSearchQuery(chunk).tokens.slice(0, 1).some(isTerm);
    const splitQuery = (query: string) => {
        const { tokens } = parseSearchQuery(query);
        return { terms: tokens.filter(isTerm), text: tokens.filter(token => !isTerm(token)).map(token => token.raw).join(' ') };
    };

    // Finished filters live as terms; free text lives in the input, editable.
    const initial = useMemo(() => splitQuery(searchQuery), []); // eslint-disable-line react-hooks/exhaustive-deps
    const [terms, setTerms] = useState<SearchToken[]>(initial.terms);
    const [draft, setDraft] = useState(initial.text);
    const [surface, setSurface] = useState<'closed' | 'suggestions' | 'filters'>('closed');
    const [highlight, setHighlight] = useState(-1);
    const [phoneSurfaceTop, setPhoneSurfaceTop] = useState(0);
    const rootRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const pushedRef = useRef(searchQuery);
    const { lineRef, rulerRef, foldedCount } = useFoldedCount(terms, isPhone, !!draft);
    const isFiltersOpen = surface === 'filters';

    // Publish terms + free text as one query. Free text filters live as typed;
    // structured tokens (terms, or one still in the box) also contribute.
    const publish = (nextTerms: SearchToken[], nextDraft: string) => {
        setTerms(nextTerms);
        setDraft(nextDraft);
        const typedText = waitsForTerms && /^[-+]?\w+:/.test(currentChunk(nextDraft)) ? withoutEnd(nextDraft, currentChunk(nextDraft)) : nextDraft.trim();
        const query = [buildQueryString(nextTerms), typedText].filter(Boolean).join(' ');
        if (query === searchQuery) return;
        pushedRef.current = query;
        setSearchQuery(query);
    };

    // Re-derive local state when the query is changed elsewhere (e.g. the filter panel).
    useEffect(() => {
        if (searchQuery === pushedRef.current) return;
        const { terms: nextTerms, text } = splitQuery(searchQuery);
        setTerms(nextTerms);
        setDraft(text);
        pushedRef.current = searchQuery;
    }, [searchQuery]);

    useDismissOnOutsideInteraction({
        insideRefs: [rootRef],
        onDismiss: () => setSurface('closed'),
        enabled: surface !== 'closed',
        closesOnScroll: false,
    });

    useLayoutEffect(() => {
        if (surface === 'closed') return;
        setPhoneSurfaceTop((rootRef.current?.getBoundingClientRect().bottom ?? 0) + SURFACE_GAP_PX);
        if (surface === 'filters') panelRef.current?.focus();
    }, [surface, isPhone]);

    useKeybindSubscription('toggle_sidebar', e => {
        // The default key is Tab, which moves between the controls while the panel has focus.
        if (isFiltersOpen && rootRef.current?.contains(document.activeElement)) return;
        e.preventDefault();
        setSurface(isFiltersOpen ? 'closed' : 'filters');
    }, [isFiltersOpen]);

    const chunk = currentChunk(draft);
    const isSuggesting = surface === 'suggestions';
    const suggestions = useMemo(
        () => (isSuggesting ? suggestForDraft(draft, vocab) : []).map(suggestion => ({
            ...suggestion,
            // How many packages have the value, also while excluding it.
            total: suggestion.kind === 'value' ? countOf?.(suggestion.insertText.replace(/^[-+]/, '')) : undefined,
        })),
        [isSuggesting, draft, vocab, countOf],
    );
    // Half a value would find nothing, so Enter and Space complete it with the first suggestion.
    const chosen = highlight < 0 && isUnfinished(chunk, vocab) && suggestions.length > 0 ? 0 : highlight;

    const moveHighlight = (to: number) => {
        setHighlight(to);
        listRef.current?.children[to]?.scrollIntoView?.({ block: 'nearest' });
    };

    const liftToken = (token: SearchToken, typed = chunk) => {
        publish([...terms.filter(t => t.raw !== token.raw), token], withoutEnd(draft, typed));
        setHighlight(-1);
    };

    const applySuggestion = (s: DraftSuggestion) => {
        const head = withoutEnd(draft, s.typed);
        // A field completion (`creator:`) keeps the caret so a value can follow.
        if (s.insertText.endsWith(':')) {
            publish(terms, (head ? `${head} ` : '') + s.insertText);
            setHighlight(-1);
        } else {
            const token = parseSearchQuery(s.insertText).tokens[0];
            if (token) liftToken(token, s.typed);
        }
        inputRef.current?.focus();
    };

    const typeField = (field: TokenField) => {
        publish(terms, `${draft.trim()} ${field}:`.trim());
        setSurface('suggestions');
        inputRef.current?.focus();
    };

    const clearAll = () => {
        publish([], '');
        if (!isFiltersOpen) inputRef.current?.focus();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown' && suggestions.length > 0) {
            e.preventDefault();
            moveHighlight(Math.min(chosen + 1, suggestions.length - 1));
            return;
        }
        if (e.key === 'ArrowUp' && suggestions.length > 0) {
            e.preventDefault();
            moveHighlight(Math.max(chosen - 1, 0));
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            if (chosen >= 0 && suggestions[chosen]) {
                applySuggestion(suggestions[chosen]);
                return;
            }
            // Nothing chosen: promote a completed field token, else just accept
            // the free text (it already filters) and close the suggestions.
            if (isStructuredToken(chunk)) liftToken(parseSearchQuery(chunk).tokens[0]);
            setSurface('closed');
            return;
        }
        if (e.key === 'Escape') {
            if (surface !== 'closed') setSurface('closed');
            else if (draft) publish(terms, '');
            return;
        }
        // Space finishes a completed field token; between words it is a normal space.
        if (e.key === ' ') {
            const quotesBalanced = (draft.match(/"/g)?.length ?? 0) % 2 === 0;
            if (quotesBalanced && isStructuredToken(chunk)) {
                e.preventDefault();
                const withQuotes = withOpenQuotes(chunk, vocab);
                if (withQuotes) publish(terms, draft.slice(0, draft.length - chunk.length) + withQuotes);
                else if (isUnfinished(chunk, vocab) && suggestions[chosen]) applySuggestion(suggestions[chosen]);
                else liftToken(parseSearchQuery(chunk).tokens[0]);
            }
            return;
        }
        if (e.key === 'Backspace' && draft === '' && terms.length > 0) {
            e.preventDefault();
            publish(terms.slice(0, -1), '');
        }
    };

    const renderTerm = (token: SearchToken) => (
        <SearchTerm
            key={token.raw.replace(/^[-+]/, '')}
            token={token}
            onFlip={() => publish(terms.map(t => (t === token ? invertToken(t) : t)), draft)}
            onRemove={() => publish(terms.filter(t => t !== token), draft)}
        />
    );
    const foldedTerms = terms.slice(0, foldedCount);
    const placeholder = terms.length > 0 ? (isPhone ? '' : 'Add more') : isPhone ? 'Search' : source.placeholder;
    const surfaceShape = 'z-50 bg-float rounded-2xl shadow-floating animate-pop max-md:fixed max-md:inset-x-3 md:absolute md:top-full md:mt-2 md:left-0 md:right-0 md:min-w-[480px]';

    return (
        <div ref={rootRef} className="relative min-w-0 flex-1 md:flex-[6_1_420px] md:max-w-[900px]">
            {isPhone && isFiltersOpen && <div className="fixed inset-0 z-40 bg-shade/70 backdrop-blur-sm" onClick={() => setSurface('closed')} />}
            <div className={clsx('flex items-center gap-2 h-[46px] pl-4 pr-1.5 bg-raised/80 rounded-pill ring-inset', surface !== 'closed' && 'relative z-50 max-md:bg-raised ring-2 ring-accent shadow-[0_0_0_5px_color-mix(in_srgb,var(--accent)_15%,transparent)]')}>
                {source.isBusy
                    ? <Loader2 size={18} className="shrink-0 animate-spin text-accent-text" />
                    : <Search size={18} className={clsx('text-soft shrink-0', terms.length > 0 && 'max-md:hidden')} />}
                <div ref={lineRef} className="flex items-center gap-1.5 flex-1 min-w-0 h-full overflow-hidden">
                    {foldedTerms.length > 0 && <FoldedTerms terms={foldedTerms} onOpen={() => setSurface('filters')} />}
                    {terms.slice(foldedCount).map(renderTerm)}
                    <input
                        id="search-input"
                        ref={inputRef}
                        className="flex-1 min-w-[40px] h-full bg-transparent outline-none text-sm text-ellipsis placeholder-muted text-content"
                        placeholder={placeholder}
                        aria-label={`Search ${source.label}`}
                        value={draft}
                        onChange={e => { publish(terms, e.target.value); setHighlight(-1); setSurface('suggestions'); }}
                        onFocus={() => setSurface('suggestions')}
                        onBlur={() => setSurface(current => (current === 'suggestions' ? 'closed' : current))}
                        onKeyDown={handleKeyDown}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                    />
                </div>
                {!isPhone && <span aria-live="polite" className="hidden min-[900px]:inline shrink-0 text-xs text-soft whitespace-nowrap tabular-nums">{source.resultCount}</span>}
                {(terms.length > 0 || draft) && (
                    <button type="button" onClick={clearAll} aria-label="Clear search" title="Clear search" className="p-1.5 rounded-full text-soft hover:text-content hover:bg-content/10 transition-colors shrink-0">
                        <X size={15} />
                    </button>
                )}
                <button
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => { inputRef.current?.blur(); setSurface(isFiltersOpen ? 'closed' : 'filters'); }}
                    onContextMenu={onFiltersContextMenu}
                    aria-expanded={isFiltersOpen}
                    aria-label="Filters"
                    title={onFiltersContextMenu ? 'Filters. Right-click for actions on all packages.' : 'Filters'}
                    className={clsx(
                        'h-[34px] px-3 shrink-0 inline-flex items-center gap-2 rounded-xl font-display text-sm font-medium transition-colors',
                        isFiltersOpen ? 'bg-accent text-accent-ink' : 'bg-content/10 text-content hover:bg-content/15',
                    )}
                >
                    <SlidersHorizontal size={16} />
                    <span className="hidden min-[1280px]:inline">Filters</span>
                </button>
            </div>
            <TermRuler terms={terms} rulerRef={rulerRef} />

            {suggestions.length > 0 && (
                <ul ref={listRef} className={clsx(surfaceShape, 'max-h-80 overflow-y-auto p-2 custom-scrollbar')} style={isPhone ? { top: phoneSurfaceTop } : undefined}>
                    {suggestions.map((s, i) => (
                        <li key={s.insertText}>
                            <button
                                type="button"
                                // Keep focus on the input so onBlur doesn't close before the click lands.
                                onMouseDown={e => e.preventDefault()}
                                onClick={() => applySuggestion(s)}
                                onMouseMove={() => setHighlight(i)}
                                className={clsx(
                                    'w-full min-h-[44px] md:min-h-[34px] flex items-center px-3 rounded-lg text-sm font-semibold text-left',
                                    i === chosen ? 'bg-accent/20 text-accent-text' : 'text-content',
                                )}
                            >
                                <span className="text-muted shrink-0">{s.field}:</span>
                                {s.kind === 'value' && <span className="truncate">{s.label}</span>}
                                {s.meaning && <span className="pl-2 truncate text-xs font-normal text-muted">{s.meaning}</span>}
                                <span className="ml-auto pl-3 text-xs text-muted shrink-0 tabular-nums">{s.total?.toLocaleString() ?? s.detail}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {isFiltersOpen && (
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label="Filters"
                    tabIndex={-1}
                    className={clsx(surfaceShape, 'flex flex-col outline-none md:max-h-[min(620px,calc(100vh-8rem))]')}
                    style={isPhone ? { top: phoneSurfaceTop, maxHeight: `calc(100dvh - ${phoneSurfaceTop}px - env(safe-area-inset-bottom) - ${SURFACE_GAP_PX}px)` } : undefined}
                >
                    {renderPanel({ foldedTerms: foldedTerms.length > 0 && foldedTerms.map(renderTerm), onTypeField: typeField })}
                    {/* Only a phone hides the packages behind the panel. Elsewhere they change beside it. */}
                    {isPhone && (
                        <footer className="shrink-0 flex gap-2 p-3">
                            <Button variant="secondary" onClick={clearAll} disabled={!searchQuery.trim()}>Clear</Button>
                            <Button variant="primary" onClick={() => setSurface('closed')} className="flex-1">
                                {source.showLabel}
                            </Button>
                        </footer>
                    )}
                </div>
            )}

            {/* Outside the panel, because pressing a menu item closes the panel first. */}
            {children}
        </div>
    );
};
