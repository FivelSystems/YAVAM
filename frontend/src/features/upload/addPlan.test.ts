import { describe, expect, it } from 'vitest';
import { planAdding } from './addPlan';

const MB = 1024 * 1024;
const file = (name: string, size = MB) => ({ id: name, original: name, name, size });
const check = (free: number, duplicates: string[] = []) => ({ space: { free, total: 100 * MB }, duplicates });
const nameOf = (library: string) => library.toUpperCase();

describe('planAdding', () => {
    it('skips a file only where it is already', () => {
        const { copies, skipped, problem } = planAdding([file('a.var'), file('b.var')], ['x', 'y'], { x: check(9 * MB, ['a.var']), y: check(8 * MB) }, nameOf);
        expect(copies.map(({ file: { name }, library }) => library + name)).toEqual(['xb.var', 'ya.var', 'yb.var']);
        expect(skipped.map(({ library }) => library)).toEqual(['x']);
        expect(problem).toBe('');
    });

    it('adds up what goes to the same disk', () => {
        const files = [file('a.var', 3 * MB)];
        expect(planAdding(files, ['x'], { x: check(5 * MB) }, nameOf).problem).toBe('');
        expect(planAdding(files, ['x', 'y'], { x: check(5 * MB), y: check(5 * MB) }, nameOf).problem).toMatch(/^Not enough space for X: 5/);
        expect(planAdding(files, ['x', 'y'], { x: check(5 * MB), y: check(4 * MB) }, nameOf).problem).toBe('');
    });

    it('names a library that cannot be reached', () => {
        expect(planAdding([file('a.var')], ['x', 'y'], { x: check(5 * MB), y: { space: null, duplicates: [] } }, nameOf).problem).toBe('Y cannot be reached right now.');
    });
});
