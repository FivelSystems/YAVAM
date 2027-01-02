import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { STATUS_FILTERS } from '../../../constants';
import { useFilterContext } from '../../../context/FilterContext';
import { useKeybindSubscription } from '../../../context/KeybindContext';
import { usePackageContext } from '../../../context/PackageContext';
import { useDismissOnOutsideInteraction } from '../../../hooks/useDismissOnOutsideInteraction';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { PackageGroupType } from '../../../utils/packageGroup';
import { buildQueryString, invertToken, licenseSlug, parseSearchQuery, SearchToken, TokenField } from '../../../utils/search';
import { getSuggestions, SearchVocabulary, Suggestion } from '../../../utils/search/suggest';
import { FilterPanel } from '../FilterPanel';
import { countMatches } from '../packageFacets';
import { SidebarGroupMenu } from '../SidebarGroupMenu';
import { FoldedTerms, SearchTerm, TermRuler, useFoldedCount } from './SearchTerm';

const SURFACE_GAP_PX = 8;

/** The whitespace-delimited word currently under the caret (empty after a space). */
const currentChunk = (draft: string): string =>
    draft.endsWith(' ') ? '' : (draft.split(/\s+/).pop() ?? '');

/** Remove the trailing word (and its leading space) from the draft. */
const stripLastChunk = (draft: string): string =>
    draft.replace(/(?:^|\s+)\S*$/, '').replace(/\s+$/, '');

/** True when a word is a complete `field:value` structured token (not free text). */
const isStructuredToken = (chunk: string): boolean => {
    const token = parseSearchQuery(chunk).tokens[0];
    return !!token && token.field !== 'text' && !!token.value;
};

const splitQuery = (query: string): { terms: SearchToken[]; text: string } => {
    const { tokens } = parseSearchQuery(query);
    return {
        terms: tokens.filter(t => t.field !== 'text'),
        text: tokens.filter(t => t.field === 'text').map(t => t.raw).join(' '),
    };
};

const ResultCount = () => {
    const { packages } = usePackageContext();
    const { filteredPkgs, searchQuery } = useFilterContext();
    const total = packages.length.toLocaleString();
    return (
        <span aria-live="polite" className="hidden min-[900px]:inline shrink-0 text-xs text-soft whitespace-nowrap tabular-nums">
            {searchQuery.trim() ? `${filteredPkgs.length.toLocaleString()} of ${total}` : `${total} ${packages.length === 1 ? 'package' : 'packages'}`}
        </span>
    );
};

/**
 * The only filter engine. Terms are typed, picked from the suggestions or picked
 * from the filter panel, and always end up in the bar. Suggestions and panel
 * share one surface below it and are never open together.
 */
export const SearchBar = () => {
    const { searchQuery, setSearchQuery, inputRef, filteredPkgs } = useFilterContext();
    const { packages, availableTags } = usePackageContext();
    const isPhone = useIsPhone();

    // Finished filters live as terms; free text lives in the input, editable.
    const initial = useMemo(() => splitQuery(searchQuery), []); // eslint-disable-line react-hooks/exhaustive-deps
    const [terms, setTerms] = useState<SearchToken[]>(initial.terms);
    const [draft, setDraft] = useState(initial.text);
    const [surface, setSurface] = useState<'closed' | 'suggestions' | 'filters'>('closed');
    const [highlight, setHighlight] = useState(-1);
    const [phoneSurfaceTop, setPhoneSurfaceTop] = useState(0);
    const [groupMenu, setGroupMenu] = useState<{ x: number; y: number; groupType: PackageGroupType; key: string } | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const pushedRef = useRef(searchQuery);
    const { lineRef, rulerRef, foldedCount } = useFoldedCount(terms, isPhone, !!draft);
    const isFiltersOpen = surface === 'filters';

    const vocab = useMemo<SearchVocabulary>(() => {
        const creators = Array.from(
            new Set(packages.map(p => p.meta?.creator).filter((c): c is string => !!c)),
        ).sort((a, b) => a.localeCompare(b));

        const typeSet = new Set<string>();
        packages.forEach(p => {
            if (p.categories && p.categories.length > 0) p.categories.forEach(c => typeSet.add(c));
            else if (p.type) typeSet.add(p.type);
        });

        const licenses = Array.from(new Set(packages.map(p => licenseSlug(p.licenseType)))).sort();

        return { creators, types: Array.from(typeSet).sort(), tags: availableTags, licenses, libraries: [...new Set(packages.flatMap(p => p.libraryName ?? []))] };
    }, [packages, availableTags]);

    // Publish terms + free text as one query. Free text filters live as typed;
    // structured tokens (terms, or one still in the box) also contribute.
    const publish = (nextTerms: SearchToken[], nextDraft: string) => {
        setTerms(nextTerms);
        setDraft(nextDraft);
        const query = [buildQueryString(nextTerms), nextDraft.trim()].filter(Boolean).join(' ');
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
        () => (isSuggesting ? getSuggestions(chunk, vocab) : []).map(suggestion => ({
            ...suggestion,
            // How many packages have the value, also while excluding it.
            total: suggestion.kind === 'value' ? countMatches(packages, suggestion.insertText.replace(/^[-+]/, '')) : undefined,
        })),
        [isSuggesting, chunk, vocab, packages],
    );

    const liftToken = (token: SearchToken) => {
        publish([...terms.filter(t => t.raw !== token.raw), token], stripLastChunk(draft));
        setHighlight(-1);
    };

    const applySuggestion = (s: Suggestion) => {
        const head = stripLastChunk(draft);
        // A field completion (`creator:`) keeps the caret so a value can follow.
        if (s.insertText.endsWith(':')) {
            publish(terms, (head ? `${head} ` : '') + s.insertText);
            setHighlight(-1);
        } else {
            const token = parseSearchQuery(s.insertText).tokens[0];
            if (token) liftToken(token);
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

    const openGroupMenu = (e: React.MouseEvent, groupType: PackageGroupType, key: string) => {
        e.preventDefault();
        setGroupMenu({ x: e.clientX, y: e.clientY, groupType, key });
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown' && suggestions.length > 0) {
            e.preventDefault();
            setHighlight(h => Math.min(h + 1, suggestions.length - 1));
            return;
        }
        if (e.key === 'ArrowUp' && suggestions.length > 0) {
            e.preventDefault();
            setHighlight(h => Math.max(h - 1, 0));
            return;
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            if (highlight >= 0 && suggestions[highlight]) {
                applySuggestion(suggestions[highlight]);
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
                liftToken(parseSearchQuery(chunk).tokens[0]);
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
    const placeholder = terms.length > 0 ? (isPhone ? '' : 'Add more') : isPhone ? 'Search' : 'Search packages, creators or tags';
    const surfaceShape = 'z-50 bg-float rounded-2xl shadow-floating animate-pop max-md:fixed max-md:inset-x-3 md:absolute md:top-full md:mt-2 md:left-0 md:right-0 md:min-w-[480px]';

    return (
        <div ref={rootRef} className="relative min-w-0 flex-1 md:flex-[6_1_420px] md:max-w-[900px]">
            {isPhone && isFiltersOpen && <div className="fixed inset-0 z-40 bg-shade/70 backdrop-blur-sm" onClick={() => setSurface('closed')} />}
            <div className={clsx('flex items-center gap-2 h-[46px] pl-4 pr-1.5 bg-raised/80 rounded-pill ring-inset', surface !== 'closed' && 'relative z-50 max-md:bg-raised ring-2 ring-accent shadow-[0_0_0_5px_color-mix(in_srgb,var(--accent)_15%,transparent)]')}>
                <Search size={18} className={clsx('text-soft shrink-0', terms.length > 0 && 'max-md:hidden')} />
                <div ref={lineRef} className="flex items-center gap-1.5 flex-1 min-w-0 h-full overflow-hidden">
                    {foldedTerms.length > 0 && <FoldedTerms terms={foldedTerms} onOpen={() => setSurface('filters')} />}
                    {terms.slice(foldedCount).map(renderTerm)}
                    <input
                        id="search-input"
                        ref={inputRef}
                        className="flex-1 min-w-[40px] h-full bg-transparent outline-none text-sm text-ellipsis placeholder-muted text-content"
                        placeholder={placeholder}
                        aria-label="Search packages"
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
                {!isPhone && <ResultCount />}
                {(terms.length > 0 || draft) && (
                    <button type="button" onClick={clearAll} aria-label="Clear search" title="Clear search" className="p-1.5 rounded-full text-soft hover:text-content hover:bg-content/10 transition-colors shrink-0">
                        <X size={15} />
                    </button>
                )}
                <button
                    type="button"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => { inputRef.current?.blur(); setSurface(isFiltersOpen ? 'closed' : 'filters'); }}
                    onContextMenu={e => openGroupMenu(e, 'status', STATUS_FILTERS.ALL)}
                    aria-expanded={isFiltersOpen}
                    aria-label="Filters"
                    title="Filters. Right-click for actions on all packages."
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
                <ul className={clsx(surfaceShape, 'max-h-80 overflow-y-auto p-2 custom-scrollbar')} style={isPhone ? { top: phoneSurfaceTop } : undefined}>
                    {suggestions.map((s, i) => (
                        <li key={s.insertText}>
                            <button
                                type="button"
                                // Keep focus on the input so onBlur doesn't close before the click lands.
                                onMouseDown={e => e.preventDefault()}
                                onClick={() => applySuggestion(s)}
                                onMouseEnter={() => setHighlight(i)}
                                className={clsx(
                                    'w-full min-h-[44px] md:min-h-[34px] flex items-center px-3 rounded-lg text-sm font-semibold text-left',
                                    i === highlight ? 'bg-accent/20 text-accent-text' : 'text-content',
                                )}
                            >
                                <span className="text-muted shrink-0">{s.field}:</span>
                                {s.kind === 'value' && <span className="truncate">{s.label}</span>}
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
                    <FilterPanel
                        foldedTerms={foldedTerms.length > 0 && foldedTerms.map(renderTerm)}
                        onFacetContextMenu={openGroupMenu}
                        onTypeField={typeField}
                    />
                    {/* Only a phone hides the packages behind the panel. Elsewhere they change beside it. */}
                    {isPhone && (
                        <footer className="shrink-0 flex gap-2 p-3">
                            <Button variant="secondary" onClick={clearAll} disabled={!searchQuery.trim()}>Clear</Button>
                            <Button variant="primary" onClick={() => setSurface('closed')} className="flex-1">
                                Show {filteredPkgs.length.toLocaleString()} {filteredPkgs.length === 1 ? 'package' : 'packages'}
                            </Button>
                        </footer>
                    )}
                </div>
            )}

            {/* Outside the panel, because pressing a menu item closes the panel first. */}
            {groupMenu && (
                <SidebarGroupMenu
                    anchor={groupMenu}
                    groupType={groupMenu.groupType}
                    groupKey={groupMenu.key}
                    packages={packages}
                    onClose={() => setGroupMenu(null)}
                />
            )}
        </div>
    );
};
