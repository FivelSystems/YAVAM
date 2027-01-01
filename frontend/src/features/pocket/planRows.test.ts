import { describe, expect, it } from 'vitest';
import { PlanCopy, PlanRow } from '../../services/actions';
import { packLines } from '../../utils/packLines';
import { countUsersLeft, doneCopies, familiesOf, withoutUnwanted } from './planRows';
import { addContent, contentId, countContent, offerKey, removeContent, splitContent } from './pocketContent';

const copy = (key: string, extra: Partial<PlanCopy> = {}): PlanCopy =>
    ({ key, library: 'lib', folder: '', filePath: key, size: 1, state: 'run', reason: '', users: [], userCount: 0, hasTwin: false, ...extra });
const row = (key: string, needs: string[] = [], parent = '', extra: Partial<PlanRow> = {}): PlanRow =>
    ({ key, needs, parent, missing: 0, copies: [copy(`${key}-file`)], package: { packageName: key } as PlanRow['package'], ...extra });

describe('planRows', () => {
    it('puts a shared and an indirect dependency under every package that needs it', () => {
        const families = familiesOf([row('a', ['x']), row('b', ['x', 'y']), row('x', ['y'], 'a'), row('y', ['x'], 'x')]);
        expect(families.map(({ root, dependencies }) => [root.key, dependencies.map(({ key }) => key)])).toEqual([['a', ['x', 'y']], ['b', ['x', 'y']]]);
    });

    it('keeps a picked package out of the dependencies of another', () => {
        expect(familiesOf([row('a', ['b']), row('b')])[0].dependencies).toEqual([]);
    });

    it('leaves out only dependencies that no wanted package asks for, and respects what was ticked by hand', () => {
        const families = familiesOf([row('a', ['x', 'z']), row('b', ['x', 'y']), row('x', [], 'a'), row('z', [], 'a'), row('y', [], 'b')]);
        expect(withoutUnwanted({ 'z-file': true }, families, ({ key }) => key === 'b')).toEqual({ 'z-file': true });
        expect(withoutUnwanted({}, families, ({ key }) => key === 'b')).toEqual({ 'z-file': false });
        expect(withoutUnwanted({}, families, () => false)).toEqual({ 'x-file': false, 'z-file': false, 'y-file': false });
    });

    it('counts more users than are named', () => {
        const user = { filePath: 'u', creator: 'U', packageName: 'u', version: '1' };
        expect(countUsersLeft(row('a', [], '', { copies: [copy('1', { users: [user], userCount: 80 }), copy('2', { users: [user], userCount: 1 })] }))).toBe(80);
    });

    it('knows what an ended job got to', () => {
        const copies = ['1', '2', '3', '4'].map(key => copy(key));
        expect(doneCopies(copies, { finished: 2, failures: [{ key: '2' }] }).map(({ key }) => key)).toEqual(['1', '3']);
    });

    it('fills the gap a wide card leaves with later small ones', () => {
        expect(packLines([1, 3, 1, 2, 1], 4, span => span)).toEqual([1, 3, 1, 2, 1]);
        expect(packLines([3, 3, 1, 1], 4, span => span)).toEqual([3, 1, 3, 1]);
    });
});

describe('pocketContent', () => {
    const on = 'C:\\Lib\\A.B.1.var', off = 'c:/lib/A.B.1.var.disabled';

    it('treats a file and its disabled name as the same', () => {
        expect(contentId(on)).toBe(contentId(off));
        expect(addContent([on], [off, 'D:/x.var', 'D:/x.var'])).toEqual([on, 'D:/x.var']);
        expect(removeContent([off, 'D:/x.var'], [on])).toEqual(['D:/x.var']);
    });

    it('counts copies of a package once, and keeps downloads apart from files', () => {
        const content = [on, 'D:/other/A.B.1.var', offerKey('42')];
        expect(countContent(content)).toBe(2);
        expect(splitContent(content)).toEqual({ paths: [on, 'D:/other/A.B.1.var'], offers: ['42'] });
    });
});
