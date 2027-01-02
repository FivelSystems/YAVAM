import { VarPackage } from '../../types';
import { FIELDS } from './fields';
import { PackagePredicate, ParsedQuery, SearchToken } from './types';

const matchText = (value: string, pkg: VarPackage): boolean => {
    const haystack = [
        pkg.fileName,
        pkg.meta?.packageName,
        pkg.meta?.creator,
    ];
    return haystack.some(field => field?.toLowerCase().includes(value));
};

const tokenMatches = ({ field, value }: SearchToken, pkg: VarPackage): boolean =>
    (field === 'text' ? matchText(value, pkg) : FIELDS[field].matches(value, pkg));

/**
 * Compile a parsed query into a predicate. Combining rules:
 * - `require` tokens of the same field OR together; different fields AND.
 * - each free-text word is its own AND clause (a search box expects "red dress"
 *   to mean both, not either).
 * - `exclude` tokens drop any package they match.
 */
export const buildMatcher = (query: ParsedQuery): PackagePredicate => {
    const requireGroups = new Map<string, SearchToken[]>();
    const excludes: SearchToken[] = [];

    query.tokens.forEach((token, index) => {
        if (token.op === 'exclude') {
            excludes.push(token);
            return;
        }
        const key = token.field === 'text' ? `text:${index}` : token.field;
        const group = requireGroups.get(key);
        if (group) group.push(token);
        else requireGroups.set(key, [token]);
    });

    return (pkg: VarPackage): boolean => {
        for (const group of requireGroups.values()) {
            if (!group.some(t => tokenMatches(t, pkg))) return false;
        }
        for (const token of excludes) {
            if (tokenMatches(token, pkg)) return false;
        }
        return true;
    };
};
