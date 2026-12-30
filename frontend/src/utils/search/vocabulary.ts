/**
 * The one list of `status:` values. The parser, the matcher, the suggestions, the filter panel
 * and the bulk actions all read it, so a filter has the same name whether it is typed or picked.
 */
export const STATUS_TERMS = [
    { value: 'enabled', label: 'Enabled' },
    { value: 'disabled', label: 'Disabled' },
    { value: 'missing', label: 'Missing dependencies' },
    { value: 'obsolete', label: 'Obsolete' },
    { value: 'duplicate', label: 'Duplicate' },
    { value: 'corrupt', label: 'Corrupt' },
    { value: 'removable', label: 'Nothing depends on it' },
    { value: 'standalone', label: 'No dependencies' },
] as const;

export const ATTENTION_STATUSES: readonly string[] = ['missing', 'obsolete', 'duplicate', 'corrupt'];

const STATUS_ALIASES: Record<string, string> = {
    'missing-deps': 'missing',
    'version-conflicts': 'obsolete',
    conflict: 'obsolete',
    'exact-duplicate': 'duplicate',
    'exact-duplicates': 'duplicate',
};

/** Older spellings still work when typed, and turn into the current word. */
export const canonicalStatus = (value: string): string => STATUS_ALIASES[value] ?? value;

export const SIZE_TERMS = [
    { value: '<50mb', label: 'Under 50 MB' },
    { value: '>100mb', label: 'Over 100 MB' },
    { value: '>500mb', label: 'Over 500 MB' },
    { value: '>1gb', label: 'Over 1 GB' },
] as const;
