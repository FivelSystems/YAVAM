import { describe, expect, it } from 'vitest';
import { VarPackage } from '../types';
import { findDependency, isBuiltinDependency, splitDependency, versionFits } from './dependency';
import table from '../../../pkg/utils/testdata/dependencies.json';

const copy = (name: string, version: string, extra: Partial<VarPackage> = {}) =>
    ({ filePath: `${name}.${version}`, meta: { creator: 'A', packageName: name, version }, isEnabled: true, ...extra }) as VarPackage;

describe('a declared dependency', () => {
    it.each(table.ids)('$id is read like in the backend', ({ id, family, wanted, builtin }) => {
        expect(splitDependency(id)).toEqual({ family, wanted });
        expect(isBuiltinDependency(id)).toBe(builtin);
    });

    it.each(table.versions)('$wanted fits the same versions as in the backend', ({ wanted, fits, others }) => {
        expect((fits as number[]).every(version => versionFits(version, wanted))).toBe(true);
        expect((others as number[]).some(version => versionFits(version, wanted))).toBe(false);
    });

    it('is the version that was asked for, or else the newest readable one', () => {
        const packages = [copy('Hair', '1'), copy('Hair', '10'), copy('Hair', '9'), copy('Hair', '11', { isCorrupt: true })];
        expect(findDependency('A.Hair.1', packages)?.meta.version).toBe('1');
        expect(findDependency('a.hair.latest', packages)?.meta.version).toBe('10');
        expect(findDependency('A.Hair.4', packages)?.meta.version).toBe('10');
        expect(findDependency('A.Hair.min9', packages)?.meta.version).toBe('10');
    });

    it('prefers the enabled one of two equal files, and knows names with dots', () => {
        expect(findDependency('A.Hair.1', [copy('Hair', '1', { isEnabled: false }), copy('Hair', '1', { filePath: 'on' })])?.filePath).toBe('on');
        expect(findDependency('A.My.Hair.1', [copy('My', '1'), copy('My.Hair', '1')])?.meta.packageName).toBe('My.Hair');
    });

    it('is not a corrupt file', () => {
        expect(findDependency('A.Hair.1', [copy('Hair', '1', { isCorrupt: true })])).toBeUndefined();
    });
});
