import { CSSProperties, useMemo } from 'react';
import { DisabledSticker, PICTURE, TILE_NAME } from '../../../components/ui/PictureTile';
import { TileWall } from '../../../components/ui/TileWall';
import { packLines } from '../../../utils/packLines';
import { PlannedPackage, PlanRow } from '../../../services/actions';
import { formatBytes } from '../../../utils/format';
import { useLibraryContext } from '../../../context/LibraryContext';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { shownPlanName } from '../actionWords';
import { PlanView } from '../useActionPlan';
import { Family, usersLeft } from '../planRows';
import { FamilyCard } from './FamilyCard';
import { PackageTile, TakeOutButton, TileProps } from './PackageTile';
import { PlanPicture } from './PlanPicture';

/** More tiles than this are only counted. */
const MAX_TILES = 300;
const countHidden = (total: number) => total > MAX_TILES && `And ${(total - MAX_TILES).toLocaleString()} more.`;

/** What is inside, before an action is chosen. */
export const ContentWall = ({ rows, privacy, onTakeOut }: { rows: PlanRow[]; privacy: CardPrivacy; onTakeOut?: (row: PlanRow) => void }) => {
    const { nameOf } = useLibraryContext();
    return (
        <TileWall footer={countHidden(rows.length)}>
            {() => rows.slice(0, MAX_TILES).map(row => {
                const pkg = row.package;
                const name = shownPlanName(pkg, privacy);
                return (
                    <div key={row.key} className="group/tile relative min-w-0 text-center">
                        <span className={PICTURE}>
                            <PlanPicture pkg={pkg} privacy={privacy} className="!block w-full h-full rounded-[inherit]" />
                            {!pkg.isEnabled && !pkg.online && <DisabledSticker />}
                        </span>
                        <b className={TILE_NAME}>{name}</b>
                        <small className="block truncate text-xs leading-5 text-soft">{pkg.online ? 'Not installed yet' : `${nameOf(pkg.library)} · ${formatBytes(pkg.size, 1)}`}</small>
                        {onTakeOut && <TakeOutButton name={name} onClick={() => onTakeOut(row)} />}
                    </div>
                );
            })}
        </TileWall>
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
        <TileWall footer={countHidden(sorted.length)}>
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
        </TileWall>
    );
};
