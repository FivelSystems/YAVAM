import { describe, expect, it } from 'vitest';
import { FoundFile } from '../../services/cleanup';
import { VarPackage } from '../../types';
import { describeStaying, isUndecided, shownFolder, sortFindings } from './cleanupFindings';

const makePackage = (filePath: string, version = '1'): VarPackage =>
    ({ filePath, fileName: filePath.split('/').pop()!, size: 100, isEnabled: !filePath.endsWith('.disabled'), meta: { creator: 'A', packageName: 'B', version } }) as VarPackage;
const found = (filePath: string, extra: Partial<FoundFile> = {}): FoundFile =>
    ({ filePath, kind: 'duplicate', set: 'a.b|1', folder: '', isSuggested: false, reason: '', newerVersion: '', user: null, ...extra });

describe('isUndecided', () => {
    const setOf = (...suggested: boolean[]) => sortFindings(suggested.map((isSuggested, index) => found(`${index}/A.B.1.var`, { isSuggested })), [], suggested.map((_, index) => makePackage(`${index}/A.B.1.var`))).duplicateSets[0];

    it('is true until the rule or the user decides', () => {
        expect(isUndecided(setOf(false, false), () => false)).toBe(true);
        expect(isUndecided(setOf(false, false), ({ pkg: { filePath } }) => filePath.startsWith('0'))).toBe(false);
        expect(isUndecided(setOf(false, true), () => false)).toBe(false);
    });
});

describe('sortFindings', () => {
    it('puts copies together and drops files that left the list', () => {
        const packages = [makePackage('A.B.1.var'), makePackage('x/A.B.1.var'), makePackage('C.D.1.var')];
        const { duplicateSets, byKind } = sortFindings([found('A.B.1.var'), found('x/A.B.1.var'), found('C.D.1.var', { set: 'c.d|1' }), found('y/C.D.1.var', { set: 'c.d|1' })], [{ filePath: 'C.D.1.var', userCount: 2 }, { filePath: 'gone.var', userCount: 0 }], packages);
        expect(duplicateSets.map(({ copies }) => copies.length)).toEqual([2]);
        expect(byKind.duplicate).toHaveLength(2);
        expect(byKind.online.map(({ pkg, isSuggested, note }) => [pkg.filePath, isSuggested, note])).toEqual([['C.D.1.var', false, 'Needed by 2']]);
    });

    it.each([
        [{ reason: 'newer', newerVersion: '3' }, 'v1, you have v3'],
        [{ reason: 'newer-disabled', newerVersion: '3' }, 'v3 is disabled'],
        [{ reason: 'used', user: { filePath: '', creator: 'C', packageName: 'Scene', version: '1' } }, 'Used by Scene'],
    ] as [Partial<FoundFile>, string][])('explains an old version: %o', (extra, note) => {
        expect(sortFindings([found('A.B.1.var', { kind: 'obsolete', ...extra })], [], [makePackage('A.B.1.var')]).byKind.obsolete[0].note).toBe(note);
    });
});

describe('describeStaying', () => {
    const copiesOf = (...paths: string[]) => sortFindings(paths.map(path => found(path)), [], paths.map(path => makePackage(path))).byKind.duplicate;
    const going = (...paths: string[]) => ({ pkg }: { pkg: VarPackage }) => paths.includes(pkg.filePath);

    it('speaks up only when what stays cannot fully stand in', () => {
        expect(describeStaying(copiesOf('A.var', 'x/A.var'), going('A.var'))).toBe('');
        expect(describeStaying(copiesOf('A.var', 'x/A.var'), going('A.var', 'x/A.var'))).toBe('No copy stays');
        expect(describeStaying(copiesOf('A.var', 'x/A.var.disabled'), going('A.var'))).toBe('Only a disabled copy stays');
        expect(describeStaying(copiesOf('A.var', 'x/A copy.var'), going('A.var'))).toBe('Only another file name stays');
    });
});

it('names folders', () => {
    expect([shownFolder(''), shownFolder('looks/new')]).toEqual(['Main folder', 'looks / new']);
});
