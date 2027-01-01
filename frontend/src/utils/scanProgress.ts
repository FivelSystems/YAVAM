import { ScanStages } from '../types';

const STAGES = ['discovery', 'scanning', 'analyzing'] as const;

export const SCAN_STEPS = ['Find files', 'Read packages', 'Check dependencies'];

/** Where each stage starts on the ring and how much of it it fills. Reading packages takes most of the time. */
const STAGE_SHARES = [{ start: 0, share: 10 }, { start: 10, share: 78 }, { start: 88, share: 12 }];

/** Index in `SCAN_STEPS` of the running step. */
export const currentStep = (stages: ScanStages): number => {
    const index = STAGES.findIndex(stage => !stages[stage].done);
    return index === -1 ? STAGES.length - 1 : index;
};

export const scanPercent = (stages: ScanStages): number => {
    if (stages.analyzing.done) return 100;
    const step = currentStep(stages);
    const { current, total } = stages[STAGES[step]];
    const { start, share } = STAGE_SHARES[step];
    return Math.round(start + (total > 0 ? Math.min(1, current / total) : 0) * share);
};

export const describeScanStep = (stages: ScanStages): string => {
    const step = currentStep(stages);
    const { current, total } = stages[STAGES[step]];
    if (step === 0) return current > 0 ? `${current.toLocaleString()} files found` : 'Finding files';
    if (step === 1) return `${current.toLocaleString()} of ${total.toLocaleString()} packages`;
    return 'Checking dependencies';
};

/** Plain words for a failed scan. The raw message belongs in the log, not on the screen. */
export const describeScanProblem = (error: string): { title: string; note: string } => {
    if (/cannot find|no such file|not exist|not found/i.test(error)) {
        return { title: 'Folder not found', note: 'If it is on another drive, check that the drive is connected.' };
    }
    if (/not in allowed libraries/i.test(error)) {
        return { title: 'Not one of your libraries', note: 'Add the folder from the library menu, or pick another library.' };
    }
    if (/denied|permission/i.test(error)) {
        return { title: 'No access', note: 'Windows does not let YAVAM read this folder.' };
    }
    return { title: 'Scan failed', note: 'Something went wrong while reading the folder.' };
};
