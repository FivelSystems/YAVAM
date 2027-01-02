import { definitionOf, FieldName, fieldNamed, fieldsOf, SearchScope } from './fields';
import { TokenField } from './types';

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
    /** Secondary hint shown dimmed (field description or match count). */
    detail?: string;
    /** The chunk to place in the input. If it ends with `:` the caret stays for a value. */
    insertText: string;
}

const quoteIfNeeded = (value: string): string => (/\s/.test(value) ? `"${value}"` : value);

const splitOperator = (draft: string): { prefix: string; body: string } => {
    if (draft.startsWith('+') || draft.startsWith('-')) {
        return { prefix: draft[0], body: draft.slice(1) };
    }
    return { prefix: '', body: draft };
};

const valuesFor = (field: FieldName, { scope, found }: SearchVocabulary): string[] => {
    const { terms, examples = [] } = definitionOf(field, scope) ?? {};
    return terms ? [...terms.map(({ value }) => value), ...examples] : found[field] ?? [];
};

/**
 * Produce autocomplete suggestions for the token currently being typed.
 * `draft` is the uncommitted chunk only (one token, optionally `+`/`-` prefixed).
 */
export const getSuggestions = (draft: string, vocab: SearchVocabulary, limit = 8): Suggestion[] => {
    const { prefix, body } = splitOperator(draft);
    const colon = body.indexOf(':');
    const suggestValue = (field: FieldName, value: string, detail?: string): Suggestion =>
        ({ kind: 'value', field, label: value, ...(detail && { detail }), insertText: `${prefix}${field}:${quoteIfNeeded(value)}` });

    // Typing a value for an explicit field → suggest matching values.
    if (colon > 0) {
        const field = fieldNamed(body.slice(0, colon));
        const valuePart = body.slice(colon + 1).toLowerCase();
        return field ? valuesFor(field, vocab).filter(value => value.toLowerCase().includes(valuePart)).slice(0, limit).map(value => suggestValue(field, value)) : [];
    }

    const term = body.toLowerCase();
    const known = fieldsOf(vocab.scope);
    const fields = known
        .filter(({ name, definition }) => name.startsWith(term) && (!definition.needsValues || valuesFor(name, vocab).length > 0))
        .map(({ name, definition }): Suggestion => ({ kind: 'field', field: name, label: `${name}:`, detail: definition.hint, insertText: `${prefix}${name}:` }));
    if (!term) return fields;

    // These never auto-apply: the search bar highlights nothing, so a bare word stays
    // plain text unless one is chosen.
    const values = known
        .filter(({ definition }) => definition.suggestsForWords)
        .flatMap(({ name }) => valuesFor(name, vocab).filter(value => value.toLowerCase().includes(term)).map(value => suggestValue(name, value, name)));
    return [...fields, ...values].slice(0, limit);
};
