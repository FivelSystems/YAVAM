import { describe, expect, it } from 'vitest';
import { STATUS_FILTERS } from '../constants';
import { VarPackage } from '../types';
import { isPackageInGroup } from './packageGroup';
import { buildMatcher, parseSearchQuery } from './search';
import { STATUS_TERMS } from './search/vocabulary';

const makePkg = (overrides: Partial<VarPackage> = {}): VarPackage => ({
    filePath: 'C:/lib/Creator.Pkg.1.var',
    fileName: 'Creator.Pkg.1.var',
    size: 100,
    isEnabled: true,
    isCorrupt: false,
    hasThumbnail: false,
    thumbnailPath: '',
    missingDeps: [],
    isDuplicate: false,
    isExactDuplicate: false,
    categories: [],
    scanPhase: 'analyzed',
    meta: { creator: 'Creator', packageName: 'Pkg', version: '1', dependencies: {} },
    ...overrides,
});

describe('isPackageInGroup', () => {
    it('matches by creator', () => {
        const pkg = makePkg({ meta: { creator: 'Alice', packageName: 'p', version: '1' } });
        expect(isPackageInGroup(pkg, 'creator', 'Alice')).toBe(true);
        expect(isPackageInGroup(pkg, 'creator', 'Bob')).toBe(false);
    });

    it('matches by type', () => {
        const pkg = makePkg({ type: 'Clothing' });
        expect(isPackageInGroup(pkg, 'type', 'Clothing')).toBe(true);
        expect(isPackageInGroup(pkg, 'type', 'Scene')).toBe(false);
    });

    it('matches the "all" status bucket unconditionally', () => {
        expect(isPackageInGroup(makePkg(), 'status', STATUS_FILTERS.ALL)).toBe(true);
    });

    it('matches enabled/disabled status, excluding corrupt packages', () => {
        expect(isPackageInGroup(makePkg({ isEnabled: true }), 'status', STATUS_FILTERS.ENABLED)).toBe(true);
        expect(isPackageInGroup(makePkg({ isEnabled: true, isCorrupt: true }), 'status', STATUS_FILTERS.ENABLED)).toBe(false);
        expect(isPackageInGroup(makePkg({ isEnabled: false }), 'status', STATUS_FILTERS.DISABLED)).toBe(true);
    });

    it('matches the corrupt status bucket', () => {
        expect(isPackageInGroup(makePkg({ isCorrupt: true }), 'status', STATUS_FILTERS.CORRUPT)).toBe(true);
        expect(isPackageInGroup(makePkg({ isCorrupt: false }), 'status', STATUS_FILTERS.CORRUPT)).toBe(false);
    });

    it('matches the standalone status bucket excluding corrupt packages', () => {
        const standalonePkg = makePkg({ meta: { creator: 'c', packageName: 'p', version: '1' } });
        expect(isPackageInGroup(standalonePkg, 'status', STATUS_FILTERS.STANDALONE)).toBe(true);
        expect(isPackageInGroup({ ...standalonePkg, isCorrupt: true }, 'status', STATUS_FILTERS.STANDALONE)).toBe(false);
    });

    it('returns false for an unknown group type', () => {
        expect(isPackageInGroup(makePkg(), 'status', 'not-a-real-bucket')).toBe(false);
    });

    // Bulk actions had their own list without "standalone", so those did nothing.
    it.each(STATUS_TERMS.map(term => term.value))('reaches exactly the packages that status:%s shows', status => {
        const packages = [
            makePkg(), makePkg({ isEnabled: false }), makePkg({ missingDeps: ['a'] }), makePkg({ isDuplicate: true }), makePkg({ isExactDuplicate: true }),
            makePkg({ isCorrupt: true }), makePkg({ isRemovable: true }), makePkg({ takenDown: { source: 'VaM Hub', lastSeen: 0, older: '' } }), makePkg({ meta: { creator: 'c', packageName: 'p', version: '1', dependencies: { 'Other.Dep.1': {} } } }),
        ];
        const reached = packages.filter(pkg => isPackageInGroup(pkg, 'status', status));
        expect(reached.length).toBeGreaterThan(0);
        expect(reached).toEqual(packages.filter(buildMatcher(parseSearchQuery(`status:${status}`))));
    });
});
