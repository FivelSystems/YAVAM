import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { UsageGap } from '../../services/usage';
import { VarPackage } from '../../types';
import { asksForUnused, buildMatcher, parseSearchQuery } from '../../utils/search';
import { describeUse } from './describeUse';
import { usePackageFacets } from './packageFacets';
import { UnusedGapPage } from './UnusedGapPage';

const context = vi.hoisted(() => ({ packages: [] as unknown[], creatorStatus: {}, typeStatus: {}, usageGap: '' as string, unreadIn: [] as string[], isOwnChecked: true }));
const open = vi.hoisted(() => vi.fn());
vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => context }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ nameOf: (path: string) => path.split('/').pop() }) }));
vi.mock('../library-manager/LibraryWindowContext', () => ({ useLibraryWindow: () => ({ open }) }));
vi.mock('../../services/host', () => ({ isHost: () => true }));

const pkg = (name: string, extra: Partial<VarPackage> = {}) => ({ filePath: name, fileName: name, size: 1, isEnabled: true, isRemovable: true, meta: { creator: 'A', packageName: name, version: '1' }, ...extra }) as VarPackage;
const unused = pkg('unused'), needed = pkg('needed', { isRemovable: false }), inScene = pkg('inScene', { isUsedByOwnFiles: true }), broken = pkg('broken', { isCorrupt: true });
const all = [unused, needed, inScene, broken];
const found = (query: string) => all.filter(buildMatcher(parseSearchQuery(query)));

describe('unused packages', () => {
    beforeEach(() => {
        open.mockClear();
        Object.assign(context, { packages: all, usageGap: '', unreadIn: [], isOwnChecked: true });
    });

    it('are those that no package and no own file needs, in the old spelling as well', () => {
        expect(found('status:unused')).toEqual([unused]);
        expect(found('status:removable')).toEqual([unused]);
        expect(found('-status:unused')).toEqual([needed, inScene, broken]);
    });

    it('are not counted while something is unread', () => {
        const facet = () => renderHook(() => usePackageFacets()).result.current.status!.find(({ value }) => value === 'unused')!;
        expect(facet()).toMatchObject({ count: 1, isUnknown: false });
        context.usageGap = 'reading';
        expect(facet()).toMatchObject({ count: undefined, isUnknown: true });
    });

    it('are recognised in a search, also when left out', () => {
        expect(['status:unused', 'hair -status:removable', 'status:enabled'].map(query => asksForUnused(parseSearchQuery(query)))).toEqual([true, true, false]);
    });

    it.each<[UsageGap, string, string | null]>([
        ['libraries', 'Something in Archive may need', 'Open libraries…'],
        ['reading', 'One of them may need', null],
        ['partial', 'One of those may need', 'See which files…'],
    ])('explains what is missing: %s', (gap, reason, button) => {
        Object.assign(context, { usageGap: gap, unreadIn: ['C:/Archive'] });
        const onClear = vi.fn();
        render(<UnusedGapPage onClear={onClear} />);
        expect(screen.getByRole('status')).toHaveTextContent(reason);
        expect(screen.getAllByRole('button')).toHaveLength(button ? 2 : 1);
        if (button) fireEvent.click(screen.getByRole('button', { name: button }));
        expect(open).toHaveBeenCalledTimes(button ? 1 : 0);
        fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
        expect(onClear).toHaveBeenCalledOnce();
    });

    it('are named in the details, and never while that is not certain', () => {
        const describeIt = (shown: VarPackage, usageGap: UsageGap = '', isOwnChecked = true) => describeUse(shown, { usageGap, unreadIn: [], isOwnChecked }, path => path);
        expect(describeIt(unused)).toBe('Unused. No package and none of your own files needs it, in any library.');
        expect(describeIt(unused, '', false)).toBe('Unused. No package in any library depends on it. Your own files are not checked.');
        expect(describeIt(inScene)).toBe('No package depends on it.');
        expect(describeIt(unused, 'partial')).toBe('No package depends on it.');
        expect(describeIt(unused, 'libraries')).toBe('No package depends on it so far. Another library is not fully read yet, so YAVAM can’t say if it is unused.');
    });
});
