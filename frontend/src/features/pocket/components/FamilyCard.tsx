import { ReactNode, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronLeft, ChevronRight, Lock, Minus, Plus } from 'lucide-react';
import { PlannedPackage, PlanRow } from '../../../services/actions';
import { countDependencies, shownPlanName } from '../actionWords';
import { Family, isAlreadyThere, isRunning, usersLeft } from '../planRows';
import { PackageTile, TileProps } from './PackageTile';

interface FamilyCardProps extends Omit<TileProps, 'row' | 'note' | 'sharedBy' | 'children'> {
    family: Family;
    isFolded: boolean;
    onFold: (root: string) => void;
    /** Dependencies that fit side by side. */
    perLine: number;
    nameOfRow: (key: string) => string;
    /** Every picked package that uses a dependency, by its row. */
    usedBy: Map<string, PlannedPackage[]>;
    isLeftOut: boolean;
    isOn: boolean;
    onToggleDependencies: (root: string) => void;
}

interface JoinLook {
    label: string;
    icon: ReactNode;
    className: string;
    isPressed?: boolean | 'mixed';
}

const FILLED = 'border-2 border-white text-status-ink bg-[linear-gradient(color-mix(in_srgb,var(--tone)_78%,white),var(--tone))]';
const PLAIN = 'bg-content text-inverse';

/** A picked package with everything it depends on beside it. */
export const FamilyCard = ({ family: { root, dependencies }, isFolded, onFold, perLine, nameOfRow, usedBy, isLeftOut, isOn, onToggleDependencies, ...tile }: FamilyCardProps) => {
    const [showsAll, setShowsAll] = useState(false);
    const foldButton = useRef<HTMLButtonElement>(null);
    const name = shownPlanName(root.package, tile.privacy);

    const running = dependencies.filter(isRunning).length;
    const there = dependencies.filter(isAlreadyThere).length;
    const settled = running + there;
    const isAllThere = there === dependencies.length;
    const held = isOn && !isLeftOut && running === 0 ? dependencies.find(row => usersLeft(row).length > 0) : undefined;

    const fold = () => {
        setShowsAll(false);
        onFold(root.key);
        // Folding lets cards close up, which can carry this one to another line.
        requestAnimationFrame(() => {
            foldButton.current?.focus({ preventScroll: true });
            foldButton.current?.scrollIntoView?.({ block: 'nearest' });
        });
    };

    /** The button shows what really happens, never only what was asked for. */
    const join = ((): JoinLook => {
        if (isLeftOut) return { className: PLAIN, icon: <Plus size={16} strokeWidth={3} />, label: `Tick ${name} first to include its dependencies` };
        if (held) return { className: 'border-2 border-white bg-warning text-status-ink', icon: <Lock size={13} strokeWidth={2.8} />, label: `Other packages use the dependencies of ${name}, so they are not included. Show which` };
        if (isAllThere) return { className: 'border-2 border-white bg-content text-inverse', icon: <Check size={15} strokeWidth={3.4} />, label: `The dependencies of ${name} are already installed` };
        if (running > 0 && settled === dependencies.length) return { className: FILLED, icon: <Check size={15} strokeWidth={3.4} />, label: `Leave out the dependencies of ${name}`, isPressed: true };
        if (running > 0) return { className: FILLED, icon: <Minus size={16} strokeWidth={3.4} />, label: `${running} of ${countDependencies(dependencies.length)} of ${name} included. ${isOn ? 'Change' : 'Include all'}`, isPressed: 'mixed' };
        return { className: PLAIN, icon: <Plus size={16} strokeWidth={3} />, label: `Include the dependencies of ${name}`, isPressed: false };
    })();

    const foldLabel = `${isFolded ? 'Unfold' : 'Fold'} dependencies of ${name}, ${running} of ${dependencies.length} included${there > 0 ? `, ${there} already installed` : ''}`;
    const own = (
        <PackageTile row={root} {...tile}>
            <button
                ref={foldButton}
                onClick={fold}
                aria-expanded={!isFolded}
                aria-label={foldLabel}
                title={foldLabel}
                className={clsx(
                    'absolute z-[3] top-1.5 right-1.5 flex items-center gap-0.5 h-6 pl-2 pr-1 rounded-md border-2 font-display text-xs font-semibold shadow-sticker rotate-[4deg] max-md:pl-1 max-md:pr-0 max-md:text-[11px] transition-transform duration-300 ease-spring hover:-rotate-3 hover:scale-110',
                    running > 0 && !isAllThere ? 'border-white text-status-ink bg-[var(--tone)]' : 'border-soft bg-float text-content',
                    root.missing > 0 && '!border-warning',
                )}
            >
                <span>{settled}/{dependencies.length}</span>
                {isFolded ? <ChevronRight size={14} strokeWidth={2.8} /> : <ChevronLeft size={14} strokeWidth={2.8} />}
            </button>
            {!isFolded && (
                <span className="absolute inset-x-0 top-0 aspect-square pointer-events-none">
                    <button
                        disabled={isLeftOut || (isAllThere && !held)}
                        aria-pressed={join.isPressed}
                        aria-label={join.label}
                        title={join.label}
                        onClick={e => (held ? tile.onOpenInfo(held, e.currentTarget) : onToggleDependencies(root.key))}
                        className={clsx('absolute z-[3] top-1/2 right-[calc(var(--gap)/-2)] w-7 h-7 max-md:w-6 max-md:h-6 translate-x-1/2 -translate-y-1/2 grid place-items-center rounded-full shadow-sticker pointer-events-auto transition-transform duration-300 ease-spring enabled:hover:scale-[1.18] after:absolute after:-inset-2', isLeftOut && 'opacity-45', join.className)}
                    >
                        {join.icon}
                    </button>
                </span>
            )}
        </PackageTile>
    );
    if (isFolded) return own;

    const across = Math.min(dependencies.length, perLine);
    const shown = showsAll || dependencies.length <= perLine ? dependencies : dependencies.slice(0, perLine - 1);
    const viaOf = (row: PlanRow) => (row.parent !== root.key && !root.needs.includes(row.key) ? `via ${nameOfRow(row.parent)}` : undefined);
    return (
        <div className="grid gap-x-[var(--gap)] gap-y-3 -m-1.5 p-1.5 rounded-2xl bg-content/5 shadow-[inset_0_1.5px_0_rgb(255_255_255_/_.09)]" style={{ gridTemplateColumns: `repeat(${across + 1}, minmax(0, 1fr))` }}>
            {own}
            <div className="col-start-2 -col-end-1 grid gap-x-[var(--gap)] gap-y-3" style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))` }}>
                {shown.map(row => {
                    const sharedBy = usedBy.get(row.key) ?? [];
                    return <PackageTile key={row.key} row={row} note={viaOf(row)} sharedBy={sharedBy.length > 1 ? sharedBy : undefined} {...tile} onTakeOut={undefined} />;
                })}
                {shown.length < dependencies.length && (
                    <button onClick={() => setShowsAll(true)} className="aspect-square self-start grid place-content-center rounded-xl bg-content/10 hover:bg-content/15 font-display text-[15px] font-semibold text-content">
                        +{dependencies.length - shown.length}<small className="text-xs">Show all</small>
                    </button>
                )}
            </div>
        </div>
    );
};
