import { VarPackage } from '../../types';
import type { FieldName } from './fields';

/**
 * How a token participates in the query.
 * - `require`  → contributes to its type's OR-group (the group must match).
 * - `exclude`  → the package is dropped if the token matches (`-token`).
 * The leading `+` operator is an explicit marker for `require`; it reads as
 * "at least one of this group must match", which is already how same-type
 * tokens combine, so it resolves to the same participation.
 */
export type TokenOp = 'require' | 'exclude';

/**
 * What a token can address: a field, or `text` for a word without a `field:` prefix, which is
 * looked for in the file name, the package name and the creator.
 */
export type TokenField = 'text' | FieldName;

export interface SearchToken {
    field: TokenField;
    op: TokenOp;
    /** The right-hand side, lower-cased and trimmed. For `text` this is the word. */
    value: string;
    /** The exact substring the user typed, preserved for chip display. */
    raw: string;
}

export interface ParsedQuery {
    tokens: SearchToken[];
}

export type PackagePredicate = (pkg: VarPackage) => boolean;
