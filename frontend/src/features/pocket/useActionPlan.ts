import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLibraryContext } from '../../context/LibraryContext';
import { useLibraryAccess } from '../../hooks/useLibraryAccess';
import { ActionMode, ActionPlan, ActionRequest, planAction, PlanCopy, PlanRow } from '../../services/actions';
import { onHostEvent } from '../../services/host';
import { OWN_FILES_CHANGED } from '../../services/ownFiles';
import { describeBackendError } from '../../utils/passwordRules';
import { OpenAction } from './PocketContext';
import { Content, contentId, splitContent } from './pocketContent';
import { familiesOf, Family, isRunning, runningCopies, Ticks, withoutUnwanted } from './planRows';

/** What was chosen in the window. */
interface Choices {
    mode: ActionMode | null;
    includesDependencies: boolean;
    /** Packages whose dependencies are treated the other way round than the main switch says. */
    exceptions: ReadonlySet<string>;
    includesUsed: boolean;
    /** Null follows the packages: where they are, or for installing the first library that lacks some. */
    targets: string[] | null;
    chosen: string[];
    ticks: Ticks;
}

/** A plan together with the choices it was made for, so that nothing on screen mixes two of them. */
export interface PlanView {
    look: ActionPlan;
    action: null | {
        mode: ActionMode;
        choices: Choices;
        targets: string[];
        request: ActionRequest;
        plan: ActionPlan;
        families: Family[];
        /** Copies that took part before anything was ticked. Groups follow them, so ticking never moves a tile. */
        startedOn: ReadonlySet<string>;
    };
}

const bringsDependencies = (mode: ActionMode | null) => mode === 'install' || mode === 'download';

const fresh = (mode: ActionMode | null, includesDependencies = bringsDependencies(mode)): Choices => ({
    mode, includesDependencies, exceptions: new Set(), includesUsed: false, targets: null, chosen: [], ticks: {},
});

const togglesIn = <T,>(set: ReadonlySet<T>, item: T): ReadonlySet<T> => {
    const next = new Set(set);
    if (!next.delete(item)) next.add(item);
    return next;
};

const hasDependencies = ({ includesDependencies, exceptions }: Choices, root: string) => includesDependencies !== exceptions.has(root);

/** Unticked by hand, which also leaves out its dependencies. */
const isUnticked = (row: PlanRow, ticks: Ticks, startedOn: ReadonlySet<string>) => {
    const own = row.copies.filter(({ key }) => startedOn.has(key));
    return own.length > 0 && own.every(({ key }) => ticks[key] === false) && !row.copies.some(({ key }) => ticks[key]);
};

/** Holds the choices of the action window and keeps the plan for them up to date. */
export const useActionPlan = (content: Content, { mode: initialMode, includesDependencies, cleanup }: OpenAction, isPaused: boolean) => {
    const { libraries, activeLibraryPath } = useLibraryContext();
    const { canEdit } = useLibraryAccess();
    const [choices, setChoices] = useState(() => fresh(initialMode, includesDependencies));
    const [view, setView] = useState<PlanView | null>(null);
    const [error, setError] = useState('');
    const [revision, setRevision] = useState(0);
    const answers = useRef(new Map<string, Promise<ActionPlan>>());

    useEffect(() => {
        const startOver = () => {
            answers.current.clear();
            setRevision(number => number + 1);
        };
        const stops = ['library:changed', 'libraries:changed', OWN_FILES_CHANGED].map(event => onHostEvent(event, startOver));
        return () => stops.forEach(stop => stop());
    }, []);

    const ask = useCallback((request: ActionRequest) => {
        const key = JSON.stringify(request);
        const known = answers.current.get(key);
        if (known) return known;
        const answer = planAction(request);
        answers.current.set(key, answer);
        answer.catch(() => answers.current.delete(key));
        return answer;
    }, []);

    useEffect(() => {
        if (isPaused) return;
        let isCurrent = true;

        const defaultTargets = (mode: ActionMode, look: ActionPlan) => {
            if (mode !== 'install') {
                const picked = new Set(content.map(contentId));
                return [...new Set(look.rows.flatMap(({ copies }) => copies.filter(({ filePath }) => picked.has(contentId(filePath))).map(({ library }) => library)))];
            }
            const isDownloading = look.rows.some(row => row.package.online);
            const order = isDownloading ? [activeLibraryPath, ...libraries.filter(path => path !== activeLibraryPath)] : libraries;
            return order.filter(path => path && canEdit(path) && (look.presence[path] ?? 0) < look.rows.length).slice(0, 1);
        };

        const makeView = async (): Promise<PlanView> => {
            const base = { ...splitContent(content), chosen: choices.chosen, includeDependencies: true, includeUsed: choices.includesUsed, cleanup };
            const look = await ask({ ...base, mode: 'look', targets: [], chosen: [], includeUsed: false, overrides: {} });
            const { mode, ticks, exceptions } = choices;
            if (!mode) return { look, action: null };

            const targets = choices.targets ?? defaultTargets(mode, look);
            const plan = (overrides: Ticks) => ask({ ...base, mode, targets, overrides });
            const structure = await plan({});
            const families = familiesOf(structure.rows);
            const startingTicks = choices.includesDependencies ? {} : withoutUnwanted({}, families, () => false);
            const starting = choices.includesDependencies ? structure : await plan(startingTicks);
            const startedOn = new Set(runningCopies(starting.rows).map(({ copy }) => copy.key));
            const isUntouched = Object.keys(ticks).length === 0 && exceptions.size === 0;
            const overrides = isUntouched ? startingTicks
                : withoutUnwanted(ticks, families, root => hasDependencies(choices, root.key) && !isUnticked(root, ticks, startedOn));
            const final = isUntouched ? starting : await plan(overrides);
            return { look, action: { mode, choices, targets, request: { ...base, mode, targets, overrides }, plan: final, families: familiesOf(final.rows), startedOn } };
        };

        makeView()
            .then(next => {
                if (!isCurrent) return;
                setView(next);
                setError('');
            })
            .catch(reason => { if (isCurrent) setError(describeBackendError(reason)); });
        return () => { isCurrent = false; };
    }, [content, choices, revision, isPaused, libraries, activeLibraryPath, canEdit, cleanup, ask]);

    const change = useCallback((patch: (previous: Choices) => Partial<Choices>) => setChoices(previous => ({ ...previous, ...patch(previous) })), []);

    const action = view?.action ?? null;
    const choose = useMemo(() => {
        const withoutTicksOf = (ticks: Ticks, rows: PlanRow[]) => {
            const keys = new Set(rows.flatMap(({ copies }) => copies.map(({ key }) => key)));
            return Object.fromEntries(Object.entries(ticks).filter(([key]) => !keys.has(key)));
        };
        const dependencyRows = () => action?.plan.rows.filter(({ parent }) => parent) ?? [];
        return {
            mode: (mode: ActionMode) => change(previous => {
                if (previous.mode === mode) return {};
                const keepsTargets = previous.mode !== null && (previous.mode === 'install') === (mode === 'install');
                return { ...fresh(mode), ...(keepsTargets && { targets: previous.targets, chosen: previous.chosen }) };
            }),
            targets: (targets: string[]) => change(previous => {
                const before = action?.targets ?? [];
                const changed = libraries.filter(path => targets.includes(path) !== before.includes(path));
                const isInChanged = (key: string) => action?.plan.rows.some(({ copies }) => copies.some(copy => copy.key === key && changed.includes(copy.library)));
                return {
                    targets,
                    chosen: [...previous.chosen.filter(path => targets.includes(path)), ...changed.filter(path => targets.includes(path))],
                    ticks: Object.fromEntries(Object.entries(previous.ticks).filter(([key]) => !isInChanged(key))),
                };
            }),
            used: (includesUsed: boolean) => change(() => ({ includesUsed, ticks: {} })),
            allDependencies: (isOn: boolean) => change(previous => ({ includesDependencies: isOn, exceptions: new Set(), ticks: withoutTicksOf(previous.ticks, dependencyRows()) })),
            dependenciesOf: (root: string) => change(previous => {
                const dependencies = action?.families.find(family => family.root.key === root)?.dependencies ?? [];
                const hasLeftOut = hasDependencies(previous, root) && dependencies.some(({ copies }) => copies.some(({ key }) => previous.ticks[key] === false));
                return {
                    // With some of them unticked by hand, the button first brings those back.
                    exceptions: hasLeftOut ? previous.exceptions : togglesIn(previous.exceptions, root),
                    ticks: withoutTicksOf(previous.ticks, dependencies),
                };
            }),
            copy: (copy: PlanCopy) => change(previous => ({ ticks: { ...previous.ticks, [copy.key]: copy.state !== 'run' } })),
            row: (row: PlanRow) => change(previous => {
                if (!action) return {};
                const shouldRun = !isRunning(row);
                const isWanted = !row.parent || action.families.some(({ root, dependencies }) =>
                    hasDependencies(previous, root.key) && !isUnticked(root, previous.ticks, action.startedOn) && dependencies.some(({ key }) => key === row.key));
                const ticks = { ...previous.ticks };
                for (const { key, state } of row.copies) {
                    if (state !== 'run' && state !== 'skip') continue;
                    // Going back to how it started removes the tick instead of forcing it, so the usual safety rules apply again.
                    if (shouldRun && isWanted && action.startedOn.has(key)) delete ticks[key];
                    else ticks[key] = shouldRun;
                }
                return { ticks };
            }),
            onlyFitting: () => change(previous => {
                if (!action) return {};
                const fitting = new Set(action.plan.fitting);
                const surplus = action.plan.rows.filter(row => !row.parent && isRunning(row) && !fitting.has(row.key));
                return { ticks: { ...previous.ticks, ...Object.fromEntries(surplus.map(({ copies }) => [copies[0].key, false])) } };
            }),
        };
    }, [action, change, libraries]);

    return {
        choices, view, error, choose,
        /** Packages were ticked or unticked by hand, which takes time to do again. */
        hasOwnPicks: Object.keys(choices.ticks).length > 0 || choices.exceptions.size > 0,
        /** The plan on screen is not for the latest choices yet. */
        isPlanning: choices.mode !== null && action?.choices !== choices,
        hasDependencies: (root: string) => hasDependencies(action?.choices ?? choices, root),
        isLeftOut: (row: PlanRow) => action !== null && isUnticked(row, action.choices.ticks, action.startedOn),
    };
};

export type PlanChooser = ReturnType<typeof useActionPlan>['choose'];
