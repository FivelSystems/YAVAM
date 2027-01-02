import { VarPackage } from '../../types';

const SIZE_UNITS: Record<string, number> = {
    b: 1,
    kb: 1024,
    mb: 1024 ** 2,
    gb: 1024 ** 3,
    tb: 1024 ** 4,
};

/** Parse a size literal like `500mb`, `1.5gb`, or bare bytes `1024` into bytes. */
const parseSize = (literal: string): number | null => {
    const match = literal.match(/^([\d.]+)\s*(b|kb|mb|gb|tb)?$/);
    if (!match) return null;
    const amount = parseFloat(match[1]);
    if (Number.isNaN(amount)) return null;
    const unit = match[2] ? SIZE_UNITS[match[2]] : 1;
    return amount * unit;
};

/** Evaluate a `size:` value (`>500mb`, `<1gb`, `10mb..100mb`, `>=1gb`) against bytes. */
export const matchSize = (value: string, bytes: number): boolean => {
    const range = value.split('..');
    if (range.length === 2) {
        const lo = parseSize(range[0]);
        const hi = parseSize(range[1]);
        if (lo === null || hi === null) return false;
        return bytes >= lo && bytes <= hi;
    }
    const bound = value.match(/^(>=|<=|>|<)?(.+)$/);
    if (!bound) return false;
    const threshold = parseSize(bound[2]);
    if (threshold === null) return false;
    switch (bound[1]) {
        case '>': return bytes > threshold;
        case '<': return bytes < threshold;
        case '>=': return bytes >= threshold;
        case '<=': return bytes <= threshold;
        default: return bytes === threshold;
    }
};

/** A package is standalone when it declares no dependencies of its own. */
const isStandalone = (pkg: VarPackage): boolean => {
    const deps = pkg.meta?.dependencies;
    return !deps || Object.keys(deps).length === 0;
};

export const matchStatus = (value: string, pkg: VarPackage): boolean => {
    const corrupt = !!pkg.isCorrupt;
    switch (value) {
        case 'enabled': return pkg.isEnabled && !corrupt;
        case 'disabled': return !pkg.isEnabled && !corrupt;
        case 'missing': return !!pkg.missingDeps?.length && !corrupt;
        case 'corrupt': return corrupt;
        case 'obsolete': return !!pkg.isDuplicate && !corrupt;
        case 'duplicate': return !!pkg.isExactDuplicate && !corrupt;
        case 'removable': return !!pkg.isRemovable && !corrupt;
        // No dependants (removable) and no dependencies (standalone) are the two
        // orthogonal dependency-relationship axes offered in the filter panel.
        case 'standalone': return isStandalone(pkg) && !corrupt;
        // hidden/visible depend on the dependency-visibility mode, which is not
        // built yet — treat as non-constraining for now.
        default: return true;
    }
};

/**
 * Evaluate a `rating:` value against the package's stored rating. Supports an
 * exact value (`rating:3`) or a single bound (`rating:>=4`, `rating:<2`). The
 * filter panel stars emit the exact form; the bounded forms are search-only.
 */
export const matchRating = (value: string, pkg: VarPackage): boolean => {
    const rating = pkg.rating ?? 0;
    const bound = value.match(/^(>=|<=|>|<)?(\d+)$/);
    if (!bound) return false;
    const threshold = parseInt(bound[2], 10);
    switch (bound[1]) {
        case '>': return rating > threshold;
        case '<': return rating < threshold;
        case '>=': return rating >= threshold;
        case '<=': return rating <= threshold;
        default: return rating === threshold;
    }
};

export const matchType = (value: string, pkg: VarPackage): boolean => {
    if (pkg.categories && pkg.categories.length > 0) {
        return pkg.categories.some(c => c.toLowerCase() === value);
    }
    return (pkg.type || '').toLowerCase() === value;
};
