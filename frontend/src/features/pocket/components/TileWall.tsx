import { CSSProperties, ReactNode, RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { PlannedPackage, PlanRow } from '../../../services/actions';
import { formatBytes } from '../../../utils/format';
import { useLibraryContext } from '../../../context/LibraryContext';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { shownPlanName } from '../actionWords';
import { PlanView } from '../useActionPlan';
import { Family, packLines, usersLeft } from '../planRows';
import { FamilyCard } from './FamilyCard';
import { DisabledSticker, PackageTile, PICTURE, TakeOutButton, TileProps } from './PackageTile';
import { PlanPicture } from './PlanPicture';

/** More tiles than this are only counted. */
const MAX_TILES = 300;
const WIDEST = 8;
const columnsFor = (width: number) => (!width || width >= 820 ? WIDEST : width < 700 ? 4 : 6);

/** Even counts, because a package with its dependencies is most often two or four tiles wide. */
const useColumns = (box: RefObject<HTMLElement>) => {
    const [columns, setColumns] = useState(WIDEST);
    useLayoutEffect(() => {
        const element = box.current;
        if (!element) return;
        const measure = () => setColumns(columnsFor(element.clientWidth));
        const observer = new ResizeObserver(measure);
        measure();
        observer.observe(element);
        return () => observer.disconnect();
    }, [box]);
    return columns;
};

const Wall = ({ hidden, children }: { hidden: number; children: (columns: number) => ReactNode }) => {
    const box = useRef<HTMLDivElement>(null);
    const columns = useColumns(box);
    return (
        <div ref={box} className="grid items-start gap-[var(--gap)] py-1.5 [--gap:18px] max-md:[--gap:14px]" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {children(columns)}
            {hidden > 0 && <p className="col-span-full text-sm text-soft">And {hidden.toLocaleString()} more.</p>}
        </div>
    );
};

/** What is inside, before an action is chosen. */
export const ContentWall = ({ rows, privacy, onTakeOut }: { rows: PlanRow[]; privacy: CardPrivacy; onTakeOut?: (row: PlanRow) => void }) => {
    const { nameOf } = useLibraryContext();
    return (
        <Wall hidden={rows.length - MAX_TILES}>
            {() => rows.slice(0, MAX_TILES).map(row => {
                const pkg = row.package;
                const name = shownPlanName(pkg, privacy);
                return (
                    <div key={row.key} className="group/tile relative min-w-0 text-center">
                        <span className={PICTURE}>
                            <PlanPicture pkg={pkg} privacy={privacy} className="!block w-full h-full rounded-[inherit]" />
                            {!pkg.isEnabled && !pkg.online && <DisabledSticker />}
                        </span>
                        <b className="block truncate font-display text-sm leading-[19px] font-medium text-content">{name}</b>
                        <small className="block truncate text-xs leading-5 text-soft">{pkg.online ? 'Not installed yet' : `${nameOf(pkg.library)} · ${formatBytes(pkg.size, 1)}`}</small>
                        {onTakeOut && <TakeOutButton name={name} onClick={() => onTakeOut(row)} />}
                    </div>
                );
            })}
        </Wall>
    );
};

interface OutcomeWallProps extends Pick<TileProps, 'privacy' | 'onToggle' | 'onTakeOut' | 'onOpenInfo'> {
    action: NonNullable<PlanView['action']>;
    isFolded: (root: string) => boolean;
    onFold: (root: string) => void;
    hasDependencies: (root: string) => boolean;
    isLeftOut: (root: PlanRow) => boolean;
    onToggleDependencies: (root: string) => void;
}

/** One wall of packages, those the action reaches first. Each one that has dependencies is a card holding them. */
export const OutcomeWall = ({ action, isFolded, onFold, hasDependencies, isLeftOut, onToggleDependencies, ...rest }: OutcomeWallProps) => {
    const { families, plan, startedOn, mode } = action;
    const { usedBy, names, sorted } = useMemo(() => {
        const users = new Map<string, PlannedPackage[]>();
        for (const { root, dependencies } of families) {
            for (const { key } of dependencies) users.set(key, [...(users.get(key) ?? []), root.package]);
        }
        const hasStarted = (row: PlanRow) => row.copies.some(({ key }) => startedOn.has(key));
        const placeOf = ({ root, dependencies }: Family) => (hasStarted(root) || dependencies.some(hasStarted) ? 0 : usersLeft(root).length > 0 ? 1 : 2);
        return {
            usedBy: users,
            names: new Map(plan.rows.map(row => [row.key, row.package])),
            sorted: [0, 1, 2].flatMap(place => families.filter(family => placeOf(family) === place)),
        };
    }, [families, plan, startedOn]);

    const nameOfRow = (key: string) => {
        const pkg = names.get(key);
        return pkg ? shownPlanName(pkg, rest.privacy) : '';
    };
    const tile = { ...rest, mode };
    return (
        <Wall hidden={sorted.length - MAX_TILES}>
            {columns => {
                const perLine = columns - 1;
                const spanOf = ({ root, dependencies }: Family) => (isFolded(root.key) ? 1 : 1 + Math.min(dependencies.length, perLine));
                return packLines(sorted.slice(0, MAX_TILES), columns, spanOf).map(family => {
                    const { root, dependencies } = family;
                    return (
                        <div key={root.key} className="min-w-0" style={{ gridColumn: `span ${spanOf(family)}`, '--tile': 1 } as CSSProperties}>
                            {dependencies.length > 0 ? (
                                <FamilyCard
                                    family={family} isFolded={isFolded(root.key)} onFold={onFold} perLine={perLine} nameOfRow={nameOfRow} usedBy={usedBy}
                                    isLeftOut={isLeftOut(root)} isOn={hasDependencies(root.key)} onToggleDependencies={onToggleDependencies} {...tile}
                                />
                            ) : <PackageTile row={root} {...tile} />}
                        </div>
                    );
                });
            }}
        </Wall>
    );
};
