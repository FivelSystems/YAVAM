import { describe, expect, it } from 'vitest';
import { VarPackage } from '../../types';
import { findCleanup, folderOf, KeepPreference, planRemovals, toCleanupItem } from './cleanupFindings';

const LIBRARY = 'C:\\VaM\\AddonPackages';
const ANY_FOLDER: KeepPreference = { rule: 'folder', folder: null };

const makePackage = (relativePath: string, extra: Partial<VarPackage> = {}): VarPackage => {
    const fileName = relativePath.split('\\').pop()!;
    const [creator, packageName, version] = fileName.split('.');
    return {
        filePath: `${LIBRARY}\\${relativePath}`, fileName, size: 100, isEnabled: !fileName.endsWith('.disabled'),
        meta: { creator, packageName, version }, ...extra,
    } as VarPackage;
};

const find = (packages: VarPackage[], preference = ANY_FOLDER) => findCleanup(packages, LIBRARY, preference);
const suggested = (packages: VarPackage[], preference = ANY_FOLDER) =>
    Object.values(find(packages, preference).byKind).flat().filter(f => f.isSuggested).map(f => f.pkg.filePath.slice(LIBRARY.length + 1));

describe('folderOf', () => {
    it('names the folder inside the library, whatever the slashes', () => {
        expect(folderOf(makePackage('A.B.1.var'), LIBRARY)).toBe('');
        expect(folderOf(makePackage('looks\\new\\A.B.1.var'), `${LIBRARY}\\`)).toBe('looks / new');
    });
});

describe('duplicates', () => {
    const inRoot = makePackage('A.B.1.var', { creationDate: '2024-01-01T00:00:00Z' });
    const inLooks = makePackage('looks\\A.B.1.var', { creationDate: '2025-01-01T00:00:00Z' });
    const inHair = makePackage('hair\\A.B.1.var', { creationDate: '2023-01-01T00:00:00Z' });

    it('keeps the only copy in a folder, and decides nothing when two are', () => {
        expect(suggested([inRoot, inLooks])).toEqual(['A.B.1.var']);
        expect(suggested([inRoot, inLooks, inHair])).toEqual([]);
        expect(suggested([inRoot, inLooks, inHair], { rule: 'folder', folder: 'hair' })).toEqual(['A.B.1.var', 'looks\\A.B.1.var']);
    });

    it('keeps the newest or the oldest', () => {
        expect(suggested([inRoot, inLooks, inHair], { rule: 'newest', folder: null })).not.toContain('looks\\A.B.1.var');
        expect(suggested([inRoot, inLooks, inHair], { rule: 'oldest', folder: null })).not.toContain('hair\\A.B.1.var');
    });

    it.each(['folder', 'newest', 'oldest'] as const)('never gives up an enabled copy for a disabled one (%s)', rule => {
        const disabledNewest = makePackage('looks\\A.B.1.var.disabled', { creationDate: '2026-01-01T00:00:00Z' });
        const disabledOldest = makePackage('hair\\A.B.1.var.disabled', { creationDate: '2020-01-01T00:00:00Z' });
        expect(suggested([inRoot, disabledNewest], { rule, folder: null })).not.toContain('A.B.1.var');
        expect(suggested([inRoot, disabledOldest], { rule, folder: null })).not.toContain('A.B.1.var');
    });

    it('decides nothing between different file names', () => {
        const renamed = makePackage('looks\\A.B.1 copy.var', { meta: inRoot.meta });
        expect(find([inRoot, renamed]).duplicateSets).toHaveLength(1);
        expect(suggested([inRoot, renamed], { rule: 'newest', folder: null })).toEqual([]);
    });

    it('does not take different sizes or unnamed files for copies', () => {
        const unnamed = { meta: { creator: '', packageName: '', version: '' } } as Partial<VarPackage>;
        expect(find([inRoot, makePackage('x\\A.B.1.var', { size: 5 })]).duplicateSets).toEqual([]);
        expect(find([makePackage('one.var', unnamed), makePackage('two.var', unnamed)]).duplicateSets).toEqual([]);
    });
});

describe('old versions', () => {
    const old = makePackage('A.B.2.var');
    const current = makePackage('A.B.10.var');

    it('suggests lower numbers, compared as numbers', () => {
        expect(suggested([old, current])).toEqual(['A.B.2.var']);
    });

    it('never counts a corrupt newer version', () => {
        const { byKind } = find([old, makePackage('A.B.10.var', { isCorrupt: true })]);
        expect(byKind.obsolete).toEqual([]);
        expect(byKind.corrupt).toHaveLength(1);
    });

    it('leaves one unticked when something asks for exactly that version', () => {
        const user = makePackage('C.Scene.1.var.disabled', { meta: { creator: 'C', packageName: 'Scene', version: '1', dependencies: { 'a.b.2': {} } } as unknown as VarPackage['meta'] });
        expect(find([old, current, user]).byKind.obsolete[0]).toMatchObject({ isSuggested: false, note: 'Used by Scene' });
    });

    it('leaves one unticked when another library may use it, or the newer one is disabled', () => {
        expect(find([{ ...old, referencedBy: ['X.Elsewhere'] } as VarPackage, current]).byKind.obsolete[0].isSuggested).toBe(false);
        expect(find([old, makePackage('A.B.10.var.disabled')]).byKind.obsolete[0].isSuggested).toBe(false);
    });

    it('lists a duplicated old version only as a duplicate', () => {
        const { byKind } = find([old, makePackage('x\\A.B.2.var'), current]);
        expect(byKind.obsolete).toEqual([]);
        expect(byKind.duplicate).toHaveLength(2);
    });
});

describe('planRemovals', () => {
    it('never names a file that is going as the one that stays', () => {
        const packages = [makePackage('A.B.1.var'), makePackage('A.B.2.var'), makePackage('A.B.3.var')];
        const findings = find(packages);
        const removals = planRemovals(findings.byKind.obsolete, packages, findings);
        expect(removals.map(r => r.keeper?.fileName)).toEqual(['A.B.3.var', 'A.B.3.var']);
    });

    it('prefers an enabled copy, and has none when every copy goes', () => {
        const packages = [makePackage('A.B.1.var'), makePackage('x\\A.B.1.var.disabled'), makePackage('y\\A.B.1.var')];
        const findings = find(packages);
        const [first, disabled, last] = findings.byKind.duplicate;
        expect(planRemovals([first], packages, findings)[0].keeper).toBe(last.pkg);
        const everything = planRemovals([first, disabled, last], packages, findings);
        expect(everything.every(r => r.keeper === undefined)).toBe(true);
        expect(toCleanupItem(everything[0])).toEqual({ filePath: first.pkg.filePath, kind: 'duplicate', size: 100, keeperPath: '' });
    });
});
