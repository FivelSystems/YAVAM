import { PackageUser, PlanCopy, PlanRow } from '../../services/actions';

/** A picked package together with everything it depends on. */
export interface Family {
    root: PlanRow;
    dependencies: PlanRow[];
}

export const isRunning = (row: PlanRow) => row.copies.some(({ state }) => state === 'run');
export const isAlreadyThere = (row: PlanRow) => row.copies.length > 0 && row.copies.every(({ reason }) => reason === 'already-there');
export const runningCopies = (rows: PlanRow[]) => rows.flatMap(row => row.copies.filter(({ state }) => state === 'run').map(copy => ({ row, copy })));
/** Copies of a dependency follow the chosen libraries, so only picked packages offer them one by one. */
export const hasSeveralCopies = (row: PlanRow) => row.copies.length > 1 && !row.parent;

/** Packages outside the action that depend on the row. The same one in two libraries counts once. */
export const usersLeft = (row: PlanRow): PackageUser[] => [
    ...new Map(row.copies.flatMap(({ users }) => users).map(user => [`${user.creator}.${user.packageName}.${user.version}`, user])).values(),
];
/** More users than are named can only be counted per copy. */
export const countUsersLeft = (row: PlanRow) => Math.max(usersLeft(row).length, ...row.copies.map(({ userCount }) => userCount));

export function familiesOf(rows: PlanRow[]): Family[] {
    const byKey = new Map(rows.map(row => [row.key, row]));
    return rows.filter(({ parent }) => !parent).map(root => {
        const found = new Map<string, PlanRow>();
        const queue = [...root.needs];
        while (queue.length > 0) {
            const row = byKey.get(queue.shift()!);
            if (!row?.parent || found.has(row.key)) continue;
            found.set(row.key, row);
            queue.push(...row.needs);
        }
        return { root, dependencies: [...found.values()] };
    });
}

export type Ticks = Record<string, boolean>;

/** Leaves out every dependency that no wanted package asks for, unless it was ticked by hand. */
export function withoutUnwanted(ticks: Ticks, families: Family[], wantsDependencies: (root: PlanRow) => boolean): Ticks {
    const wanted = new Set(families.filter(({ root }) => wantsDependencies(root)).flatMap(({ dependencies }) => dependencies));
    const next = { ...ticks };
    for (const { dependencies } of families) {
        for (const { copies } of dependencies.filter(row => !wanted.has(row))) {
            for (const { key } of copies) next[key] ??= false;
        }
    }
    return next;
}

/** The copies an ended job got to. Items run in order, so what was not reached comes last. */
export function doneCopies(confirmed: PlanCopy[], { finished, failures }: { finished: number; failures: { key: string }[] }): PlanCopy[] {
    const failed = new Set(failures.map(({ key }) => key));
    return confirmed.slice(0, finished + failures.length).filter(({ filePath }) => !failed.has(filePath));
}

/** Orders items so that every line is filled: later, smaller ones use the room a wide one leaves. */
export function packLines<T>(items: T[], columns: number, spanOf: (item: T) => number): T[] {
    const lines: { free: number; items: T[] }[] = [];
    let firstOpen = 0;
    for (const item of items) {
        const span = spanOf(item);
        let line = lines.slice(firstOpen).find(({ free }) => free >= span);
        if (!line) lines.push(line = { free: columns, items: [] });
        line.items.push(item);
        line.free -= span;
        while (firstOpen < lines.length && lines[firstOpen].free === 0) firstOpen++;
    }
    return lines.flatMap(line => line.items);
}
