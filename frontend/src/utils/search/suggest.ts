import { definitionOf, FieldName, fieldNamed, fieldsOf, SearchScope } from './fields';
import { quoteIfNeeded } from './tokens';
import { TokenField } from './types';
import { canonicalStatus, Term } from './vocabulary';

/** What can be searched for on a screen. */
export interface SearchVocabulary {
    scope: SearchScope;
    /** Values of the fields that have no fixed ones, taken from the packages. */
    found: Partial<Record<FieldName, string[]>>;
}

export interface Suggestion {
    /** `field` completes a `field:` prefix; `value` completes a whole token. */
    kind: 'field' | 'value';
    field: TokenField;
    /** Text shown in the dropdown row. */
    label: string;
    /** What the value is called in the filter panel, if that is another word. */
    meaning?: string;
    /** Secondary hint shown dimmed (field description or match count). */
    detail?: string;
    /** The chunk to place in the input. If it ends with `:` the caret stays for a value. */
    insertText: string;
}

/** A suggestion for what stands at the end of the search bar. */
export interface DraftSuggestion extends Suggestion {
    /** The end of the draft that it takes the place of. */
    typed: string;
}

/** For plain words and for fields that can have hundreds of values. Fixed values are all listed. */
const MAX_SUGGESTIONS = 8;
/** A name such as "Missing dependencies" is typed as several words. */
const MAX_WORDS_IN_NAME = 3;

const splitOperator = (draft: string): { prefix: string; body: string } => {
    if (draft.startsWith('+') || draft.startsWith('-')) {
        return { prefix: draft[0], body: draft.slice(1) };
    }
    return { prefix: '', body: draft };
};

/** "Taken down", "taken-down" and "taken_down" are the same to someone who types. */
const plain = (text: string): string => text.toLowerCase().replace(/["_\s-]+/g, ' ').trim();

const termsFor = (field: FieldName, { scope, found }: SearchVocabulary): readonly Term[] =>
    definitionOf(field, scope)?.terms ?? (found[field] ?? []).map(value => ({ value, label: value }));

const examplesFor = (field: FieldName, { scope }: SearchVocabulary): Term[] =>
    (definitionOf(field, scope)?.examples ?? []).map(value => ({ value, label: value }));

const NO_MATCH = 3;

/** How well a term fits what was typed: from its start, from the start of a word, or anywhere. */
const distance = ({ value, label, aliases = [] }: Term, typed: string): number =>
    Math.min(...[value, label, ...aliases].map(plain).map(name => {
        if (name.startsWith(typed)) return 0;
        if (name.includes(` ${typed}`)) return 1;
        return name.includes(typed) ? 2 : NO_MATCH;
    }));

const bestFirst = <T extends { term: Term }>(candidates: T[], typed: string): T[] =>
    candidates
        .map(candidate => ({ candidate, rank: distance(candidate.term, typed) }))
        .filter(({ rank }) => rank < NO_MATCH)
        .sort((a, b) => a.rank - b.rank)
        .map(({ candidate }) => candidate);

const suggestValue = (prefix: string, field: FieldName, { value, label }: Term): Suggestion => ({
    kind: 'value', field, label: value,
    ...(plain(label) !== plain(value) && { meaning: label }),
    insertText: `${prefix}${field}:${quoteIfNeeded(value)}`,
});

/** The field and value of a chunk such as `-status:tak`. Null for a plain word. */
const readField = (chunk: string): { prefix: string; name: string; value: string } | null => {
    const { prefix, body } = splitOperator(chunk);
    const colon = body.indexOf(':');
    return colon > 0 ? { prefix, name: body.slice(0, colon), value: body.slice(colon + 1).replace(/"/g, '') } : null;
};

/**
 * Produce autocomplete suggestions for the token currently being typed.
 * `draft` is the uncommitted chunk only (one token, optionally `+`/`-` prefixed).
 */
export const getSuggestions = (draft: string, vocab: SearchVocabulary): Suggestion[] => {
    const typedField = readField(draft);
    if (typedField) {
        const { prefix, name, value } = typedField;
        const field = fieldNamed(name);
        if (!field) return [];
        const terms = [...termsFor(field, vocab), ...examplesFor(field, vocab)].map(term => ({ term }));
        const limit = definitionOf(field, vocab.scope)?.hasMany ? MAX_SUGGESTIONS : Infinity;
        return bestFirst(terms, plain(value)).slice(0, limit).map(({ term }) => suggestValue(prefix, field, term));
    }

    const { prefix, body } = splitOperator(draft);
    const word = plain(body);
    const known = fieldsOf(vocab.scope);
    const fields = known
        .filter(({ name, definition }) => (name.startsWith(word) || definition.title.toLowerCase().startsWith(word)) && (!definition.needsValues || termsFor(name, vocab).length > 0))
        .map(({ name, definition }): Suggestion => ({ kind: 'field', field: name, label: `${name}:`, detail: definition.hint, insertText: `${prefix}${name}:` }));
    if (!word) return fields;

    // These never auto-apply: the search bar highlights nothing, so a bare word stays
    // plain text unless one is chosen.
    const values = bestFirst(known.flatMap(({ name }) => termsFor(name, vocab).map(term => ({ field: name, term }))), word)
        .map(({ field, term }) => suggestValue(prefix, field, term));
    return [...fields, ...values].slice(0, MAX_SUGGESTIONS);
};

/** The term or word at the end of a draft, with its quotes. Empty after a space. */
export const currentChunk = (draft: string): string => {
    let start = 0;
    let isQuoted = false;
    for (let i = 0; i < draft.length; i++) {
        if (draft[i] === '"') isQuoted = !isQuoted;
        else if (!isQuoted && /\s/.test(draft[i])) start = i + 1;
    }
    return draft.slice(start);
};

/** The draft without what was typed last. */
export const withoutEnd = (draft: string, typed: string): string => draft.slice(0, draft.length - typed.length).trimEnd();

/** Suggestions for the end of a draft, also when a name was typed as several plain words. */
export const suggestForDraft = (draft: string, vocab: SearchVocabulary): DraftSuggestion[] => {
    const chunk = currentChunk(draft);
    const lastWord = getSuggestions(chunk, vocab).map(suggestion => ({ ...suggestion, typed: chunk }));
    if (!chunk || readField(chunk)) return lastWord;

    const suggestions: DraftSuggestion[] = [];
    for (let words = MAX_WORDS_IN_NAME; words > 1; words--) {
        const typed = draft.match(new RegExp(`(?:^|\\s)([^\\s:"]+(?:\\s+[^\\s:"]+){${words - 1}})$`))?.[1];
        if (typed) suggestions.push(...getSuggestions(typed, vocab).map(suggestion => ({ ...suggestion, typed })));
    }
    const all = new Map<string, DraftSuggestion>();
    for (const suggestion of [...suggestions, ...lastWord]) {
        if (!all.has(suggestion.insertText)) all.set(suggestion.insertText, suggestion);
    }
    return [...all.values()].slice(0, MAX_SUGGESTIONS);
};

/**
 * Whether a typed value is only the beginning of one that exists, such as `status:tak`. Never
 * for values that can be made up, and not where only some of the values are known.
 */
export const isUnfinished = (chunk: string, vocab: SearchVocabulary): boolean => {
    const typed = readField(chunk);
    const field = typed && fieldNamed(typed.name);
    const definition = field && definitionOf(field, vocab.scope);
    if (!definition || !typed.value || definition.typeLabel || (vocab.scope === 'online' && !definition.terms)) return false;
    const value = field === 'status' ? canonicalStatus(typed.value.toLowerCase()) : typed.value.toLowerCase();
    const known = [...termsFor(field, vocab), ...examplesFor(field, vocab)];
    return !known.some(term => term.value.toLowerCase() === value);
};

/** Opens quotes for a value that goes on after a space, such as `library:My `. Null if none does. */
export const withOpenQuotes = (chunk: string, vocab: SearchVocabulary): string | null => {
    const typed = readField(chunk);
    const field = typed && fieldNamed(typed.name);
    if (!field || !typed.value || chunk.includes('"')) return null;
    const start = `${typed.value.toLowerCase()} `;
    const goesOn = termsFor(field, vocab).some(({ value }) => value.toLowerCase().startsWith(start));
    return goesOn ? `${typed.prefix}${typed.name}:"${typed.value} ` : null;
};
