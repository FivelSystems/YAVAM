import { OnlineList, OnlineQuery, Price } from '../../services/discover';
import { buildQueryString, parseSearchQuery, SearchToken, TokenField } from '../../utils/search';
import { PRICE_TERMS } from '../../utils/search/vocabulary';

/** What the search bar says, in the words of the VaM Hub. */
export type OnlineFilters = Pick<OnlineQuery, 'lists' | 'text' | 'creator' | 'tag' | 'types' | 'price' | 'excluded'>;

export const LIST_OF_STATUS: Record<string, OnlineList> = { needed: 'missing', update: 'updates' };

/** The VaM Hub takes only one of each. */
const SINGLE_FIELDS: readonly TokenField[] = ['creator', 'tag', 'price'];

/** As it was typed, because the VaM Hub may care about capitals. */
const writtenValue = ({ raw }: SearchToken) => raw.slice(raw.indexOf(':') + 1);
const isPrice = (value: string): value is Price => PRICE_TERMS.some(term => term.value === value);

/** Drops what the VaM Hub could not answer: of two creators, tags or prices only the last one picked stays. */
export const fitToHub = (query: string): string => {
    const { tokens } = parseSearchQuery(query);
    const isReplaced = (token: SearchToken, index: number) => token.op === 'require' && SINGLE_FIELDS.includes(token.field) &&
        tokens.some((other, otherIndex) => otherIndex > index && other.op === 'require' && other.field === token.field);
    const kept = tokens.filter((token, index) => !isReplaced(token, index));
    return kept.length === tokens.length ? query : buildQueryString(kept);
};

export const readOnlineFilters = (query: string): OnlineFilters => {
    const { tokens } = parseSearchQuery(query);
    const of = (op: SearchToken['op'], field: TokenField) => tokens.filter(token => token.op === op && token.field === field);
    const required = (field: TokenField) => of('require', field).map(writtenValue);
    const excluded = (field: TokenField) => of('exclude', field).map(writtenValue);
    const listsOf = (statuses: string[]) => statuses.flatMap(status => LIST_OF_STATUS[status] ?? []);
    return {
        lists: listsOf(required('status')),
        text: required('text').join(' '),
        creator: required('creator')[0] ?? '',
        tag: required('tag')[0] ?? '',
        types: required('type'),
        price: required('price').map(value => value.toLowerCase()).find(isPrice) ?? '',
        excluded: {
            words: of('exclude', 'text').map(({ value }) => value),
            creators: excluded('creator'),
            tags: excluded('tag'),
            types: excluded('type'),
            prices: excluded('price').map(value => value.toLowerCase()).filter(isPrice),
            lists: listsOf(excluded('status')),
        },
    };
};

/** The terms without the words, to tell picking a filter from typing. */
export const termsOf = (query: string): string => buildQueryString(parseSearchQuery(query).tokens.filter(({ field }) => field !== 'text'));
