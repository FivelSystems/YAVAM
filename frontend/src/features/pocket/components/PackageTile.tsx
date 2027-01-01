import { ReactNode } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, Link2, Moon, X } from 'lucide-react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { ActionMode, PackageUser, PlannedPackage, PlanRow } from '../../../services/actions';
import { formatBytes } from '../../../utils/format';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { REASONS, shownPlanName } from '../actionWords';
import { countUsersLeft, hasSeveralCopies, isAlreadyThere, isRunning, usersLeft } from '../planRows';
import { PlanPicture } from './PlanPicture';

export const PICTURE = 'relative block w-full aspect-square mb-1.5 rounded-xl shadow-picture transition duration-300 ease-spring';
export const STICKER = 'inline-flex items-center gap-1 h-6 px-2 rounded-md border-2 border-soft bg-float font-display text-xs font-semibold text-content shadow-sticker';

export const DisabledSticker = () => <span className={clsx(STICKER, 'absolute z-[2] left-1 bottom-1.5 -rotate-[4deg] max-md:w-6 max-md:px-0 max-md:justify-center')}><Moon size={12} /><span className="max-md:hidden">Disabled</span></span>;

export const TakeOutButton = ({ name, onClick }: { name: string; onClick: () => void }) => (
    <button
        aria-label={`Take ${name} out of the pocket`}
        title="Take out"
        onClick={onClick}
        className="absolute z-[3] right-1.5 top-0 mt-[calc(100%-34px)] w-7 h-7 grid place-items-center rounded-full bg-black/75 text-white md:opacity-0 group-hover/tile:opacity-100 focus-visible:opacity-100"
    >
        <X size={14} />
    </button>
);

interface TileLineProps {
    row: PlanRow;
    mode: ActionMode;
    privacy: CardPrivacy;
    sharedBy: PlannedPackage[];
    note?: string;
    onOpenInfo: (row: PlanRow, button: HTMLElement) => void;
}

/** The line under the name: who uses the package, which of its copies take part, or simply where it is. */
const TileLine = ({ row, mode, privacy, sharedBy, note, onOpenInfo }: TileLineProps) => {
    const { nameOf } = useLibraryContext();
    const isOn = isRunning(row);
    const isThere = isAlreadyThere(row);
    const left = usersLeft(row);
    const hasCopies = hasSeveralCopies(row) && !isThere;
    const running = row.copies.filter(({ state }) => state === 'run');
    const explained = row.copies.filter(({ reason }) => reason && reason !== 'skipped');
    const reason = explained.length > 0 && explained.length === row.copies.length ? REASONS[explained[0].reason] : '';
    const users: (PackageUser | PlannedPackage)[] = left.length > 0 && (!isOn || !hasCopies) ? left : reason ? [] : sharedBy;

    if (users.length > 0 || hasCopies) {
        const count = left.length > 0 ? countUsersLeft(row) : users.length;
        const isWarning = left.length > 0 && users.length > 0;
        const rest = row.copies.length - running.length;
        return (
            <button
                aria-haspopup="dialog"
                onClick={e => onOpenInfo(row, e.currentTarget)}
                className={clsx(
                    'relative mx-auto flex items-center justify-center gap-1 max-w-full h-5 rounded-md text-xs text-soft hover:text-content after:absolute after:-inset-1.5',
                    users.length > 0 && 'pl-2 pr-1 font-bold text-content',
                    users.length > 0 && (isWarning ? 'bg-warning/25 shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--warning)_65%,transparent)]' : 'bg-content/10 hover:bg-content/20'),
                )}
            >
                {users.length > 0 ? (
                    <>
                        <span className="truncate">Used by {count.toLocaleString()}</span>
                        <PlanPicture pkg={users[0]} privacy={privacy} iconSize={10} className="w-4 h-4 shrink-0 rounded max-md:hidden" />
                    </>
                ) : (
                    <>
                        <span className="truncate">{running.map(({ library }) => nameOf(library)).join(', ') || REASONS[explained[0]?.reason ?? ''] || 'No copy picked'}</span>
                        {running.length > 0 && rest > 0 && <span className="shrink-0 px-1.5 rounded bg-content/15 text-[11px] font-bold text-content">+{rest}</span>}
                    </>
                )}
                <ChevronDown size={13} className="shrink-0" />
            </button>
        );
    }

    const [only] = row.copies;
    const folder = mode === 'delete' && running[0]?.folder;
    const place = !row.parent && mode !== 'install' && only ? nameOf(only.library) : '';
    const fact = isThere ? `in ${row.copies.length > 1 ? `${row.copies.length} libraries` : nameOf(only.library)}` : reason || note || folder || [place, formatBytes(row.package.size, 1)].filter(Boolean).join(' · ');
    return <small className={clsx('block truncate text-xs leading-5', isThere ? 'font-bold text-content' : 'text-soft')}>{fact}</small>;
};

export interface TileProps extends Omit<TileLineProps, 'sharedBy'> {
    sharedBy?: PlannedPackage[];
    onToggle: (row: PlanRow) => void;
    onTakeOut?: (row: PlanRow) => void;
    /** Lies on the picture, beside the tick. */
    children?: ReactNode;
}

/** One package of the plan. Its whole picture is the tick. */
export const PackageTile = ({ row, onToggle, onTakeOut, sharedBy = [], children, ...line }: TileProps) => {
    const { package: pkg } = row;
    const isOn = isRunning(row);
    const isThere = isAlreadyThere(row);
    const isFixed = !isOn && row.copies.every(({ state }) => state === 'locked' || state === 'available');
    const name = shownPlanName(pkg, line.privacy);
    return (
        <div className="group/tile relative min-w-0 self-start text-center" title={[name, line.note].filter(Boolean).join('\n')}>
            <button
                role="checkbox"
                aria-checked={isOn}
                aria-label={isThere ? `${name}, already installed` : name}
                disabled={isFixed}
                onClick={() => onToggle(row)}
                className={clsx(
                    PICTURE,
                    isOn && 'outline outline-4 outline-[var(--tone)] scale-[.94]',
                    isThere && 'outline outline-4 outline-content/50 scale-[.94]',
                    !isOn && !isFixed && 'playful:hover:-translate-y-1 playful:hover:-rotate-[.9deg]',
                )}
            >
                <PlanPicture pkg={pkg} privacy={line.privacy} className={clsx('!block w-full h-full rounded-[inherit]', !isOn && !isThere && 'saturate-[.45] brightness-[.6] opacity-60')} />
                <span className="absolute inset-0 rounded-[inherit] bg-sheen pointer-events-none" />
                {!isFixed && (
                    <span aria-hidden="true" className={clsx('absolute z-[1] top-[7px] left-[7px] w-6 h-6 grid place-items-center rounded-md', isOn ? 'bg-[var(--tone)] text-status-ink playful:animate-squish' : 'bg-black/60 shadow-[inset_0_0_0_1.5px_rgb(255_255_255_/_.8)]')}>
                        {isOn && <Check size={14} strokeWidth={3} />}
                    </span>
                )}
                {isThere && <span className={clsx(STICKER, 'absolute z-[2] left-1 bottom-1.5 -rotate-[4deg]')}><Check size={12} strokeWidth={3.4} /><span className="max-md:hidden">Installed</span></span>}
                {!pkg.isEnabled && !pkg.online && !isThere && <DisabledSticker />}
                {sharedBy.length > 0 && <span className={clsx(STICKER, 'absolute z-[2] right-1 bottom-1.5 w-6 px-0 justify-center -rotate-[8deg]')}><Link2 size={12} /></span>}
            </button>
            {children}
            <b className={clsx('block truncate font-display text-sm leading-[19px] font-medium text-content', !isOn && !isThere && 'opacity-70')}>{name}</b>
            <TileLine row={row} sharedBy={sharedBy} {...line} />
            {onTakeOut && !row.parent && <TakeOutButton name={name} onClick={() => onTakeOut(row)} />}
        </div>
    );
};
