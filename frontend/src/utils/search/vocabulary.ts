export interface Term {
    value: string;
    label: string;
    /** Older or other spellings that still work when typed. */
    aliases?: readonly string[];
}

/**
 * The one list of `status:` values. The parser, the matcher, the suggestions, the filter panel
 * and the bulk actions all read it, so a filter has the same name whether it is typed or picked.
 */
export const STATUS_TERMS = [
    { value: 'enabled', label: 'Enabled' },
    { value: 'disabled', label: 'Disabled' },
    { value: 'missing', label: 'Missing dependencies', aliases: ['missing-deps'] },
    { value: 'obsolete', label: 'Obsolete', aliases: ['version-conflicts', 'conflict'] },
    { value: 'duplicate', label: 'Duplicate', aliases: ['exact-duplicate', 'exact-duplicates'] },
    { value: 'corrupt', label: 'Corrupt' },
    { value: 'unused', label: 'Unused', aliases: ['removable'] },
    { value: 'standalone', label: 'No dependencies' },
    { value: 'taken-down', label: 'Taken down', aliases: ['archived'] },
] as const;

/** The `status:` values of Discover, where packages are compared with the open library. */
export const ONLINE_STATUS_TERMS = [
    { value: 'needed', label: 'Missing here' },
    { value: 'update', label: 'Update available' },
] as const;

export const PRICE_TERMS = [
    { value: 'free', label: 'Free' },
    { value: 'paid', label: 'Paid' },
    { value: 'early-access', label: 'Early access' },
] as const;

/** The categories the VaM Hub has, by the names they have in the library. */
export const ONLINE_TYPE_TERMS: readonly Term[] = ['Look', 'Scene', 'Clothing', 'Hair', 'Pose', 'Asset', 'Plugin', 'Morph', 'Skin', 'Texture', 'Sound', 'Environment', 'Animation']
    .map(value => ({ value, label: value }));

/** The stars pick one exact rating. */
export const RATING_TERMS = [
    { value: '>=4', label: '4 or more' },
    { value: '>=3', label: '3 or more' },
    { value: '0', label: 'Not rated' },
] as const;

export const ATTENTION_STATUSES: readonly string[] = ['missing', 'obsolete', 'duplicate', 'corrupt'];

const STATUS_ALIASES: Record<string, string> = Object.fromEntries(
    STATUS_TERMS.flatMap(({ value, aliases = [] }: Term) => aliases.map(alias => [alias, value])),
);

/** Older spellings still work when typed, and turn into the current word. */
export const canonicalStatus = (value: string): string => STATUS_ALIASES[value] ?? value;

export const SIZE_TERMS = [
    { value: '<50mb', label: 'Under 50 MB' },
    { value: '>100mb', label: 'Over 100 MB' },
    { value: '>500mb', label: 'Over 500 MB' },
    { value: '>1gb', label: 'Over 1 GB' },
] as const;
