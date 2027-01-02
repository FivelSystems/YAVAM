import { formatBytes } from '../../utils/format';
import { TargetCheck } from './useTargetChecks';

export interface PlannedFile {
    id: string;
    original: string | File;
    name: string;
    size: number;
}

export interface PlannedCopy {
    file: PlannedFile;
    library: string;
}

export interface AddPlan {
    copies: PlannedCopy[];
    /** Files that a library holds already. */
    skipped: PlannedCopy[];
    /** Why nothing can be added, or "". */
    problem: string;
}

/** Libraries whose disks have exactly the same space are on one disk, so they share it. */
const diskOf = ({ space }: TargetCheck) => `${space?.free}/${space?.total}`;

/** Works out which file goes to which library. */
export const planAdding = (files: PlannedFile[], targets: string[], checks: Record<string, TargetCheck>, nameOf: (library: string) => string): AddPlan => {
    const all = targets.flatMap(library => files.map(file => ({ file, library })));
    const isHeld = ({ file, library }: PlannedCopy) => checks[library]?.duplicates.includes(file.name) ?? false;
    const copies = all.filter(copy => !isHeld(copy));
    const plan = { copies, skipped: all.filter(isHeld), problem: '' };
    if (copies.length === 0 || targets.some(library => !checks[library])) return plan;

    const gone = targets.find(library => !checks[library].space);
    if (gone) return { ...plan, problem: `${targets.length > 1 ? nameOf(gone) : 'This library'} cannot be reached right now.` };

    const neededOn: Record<string, number> = {};
    for (const { file, library } of copies) {
        const disk = diskOf(checks[library]);
        neededOn[disk] = (neededOn[disk] ?? 0) + file.size;
    }
    const full = targets.find(library => checks[library].space!.free < (neededOn[diskOf(checks[library])] ?? 0));
    if (!full) return plan;
    const where = targets.length > 1 ? ` for ${nameOf(full)}` : '';
    return { ...plan, problem: `Not enough space${where}: ${formatBytes(checks[full].space!.free)} free, ${formatBytes(neededOn[diskOf(checks[full])])} needed.` };
};
