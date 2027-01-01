import { describe, expect, it } from 'vitest';
import { ScanStages } from '../types';
import { currentStep, describeScanProblem, describeScanStep, scanPercent } from './scanProgress';

const stage = (current = 0, total = 0, done = false) => ({ current, total, done });
const DONE = stage(5, 5, true);
const stages = (discovery = stage(), scanning = stage(), analyzing = stage()): ScanStages => ({ discovery, scanning, analyzing });

describe('scan progress', () => {
    it('only ever moves forward from one step to the next', () => {
        const course = [stages(), stages(stage(5, 10)), stages(DONE), stages(DONE, stage(50, 100)), stages(DONE, DONE), stages(DONE, DONE, DONE)];
        expect(course.map(scanPercent)).toEqual([0, 5, 10, 49, 88, 100]);
        expect(course.map(currentStep)).toEqual([0, 0, 1, 1, 2, 2]);
    });

    it('never passes 100 when more arrives than announced', () => {
        expect(scanPercent(stages(DONE, stage(150, 100)))).toBe(88);
    });

    it('says what is happening', () => {
        expect(describeScanStep(stages())).toBe('Finding files');
        expect(describeScanStep(stages(stage(12, 0)))).toBe('12 files found');
        expect(describeScanStep(stages(DONE, stage(3, 9)))).toBe('3 of 9 packages');
        expect(describeScanStep(stages(DONE, DONE))).toBe('Checking dependencies');
    });

    it.each([
        ['CreateFile D:\\x: The system cannot find the path specified.', 'Folder not found'],
        ['access denied: path not in allowed libraries', 'Not one of your libraries'],
        ['open D:\\x: Access is denied.', 'No access'],
        ['something odd', 'Scan failed'],
    ])('explains "%s"', (error, title) => {
        expect(describeScanProblem(error).title).toBe(title);
    });
});
