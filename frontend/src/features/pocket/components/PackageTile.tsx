import { ReactNode } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, Files, Link2, X } from 'lucide-react';
import { DisabledSticker, LIFTS_ON_HOVER, PICKED_PICTURE, PICTURE, PictureSheen, STICKER, TILE_NAME, TileButton, TileTick } from '../../../components/ui/PictureTile';
import { useLibraryContext } from '../../../context/LibraryContext';
import { ActionMode, PackageUser, PlannedPackage, PlanRow } from '../../../services/actions';
import { formatBytes } from '../../../utils/format';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { REASONS, shownPlanName } from '../actionWords';
import { countUsersLeft, hasSeveralCopies, isAlreadyThere, isRunning, ownUseOf, usersLeft } from '../planRows';
import { PlanPicture } from './PlanPicture';

export const TakeOutButton = ({ name, onClick }: { name: string; onClick: () => void }) => <TileButton label={`Take ${name} out of the pocket`} title="Take out" Icon={X} onClick={onClick} />;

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
    const ownUse = ownUseOf(row);
    const hasCopies = hasSeveralCopies(row) && !isThere;
    const running = row.copies.filter(({ state }) => state === 'run');
    const explained = row.copies.filter(({ reason }) => reason && reason !== 'skipped');
    const reason = explained.length > 0 && explained.length === row.copies.length ? REASONS[explained[0].reason] : '';
    const users: (PackageUser | PlannedPackage)[] = left.length > 0 && (!isOn || !hasCopies) ? left : reason ? [] : sharedBy;

    const showsOwnUse = ownUse !== null && (!isOn || !hasCopies);
    if (users.length > 0 || showsOwnUse || hasCopies) {
        const showsUsers = users.length > 0 || showsOwnUse;
        const count = (left.length > 0 ? countUsersLeft(row) : showsOwnUse ? 0 : users.length) + (showsOwnUse ? ownUse.count : 0);
        const isWarning = showsUsers && (left.length > 0 || showsOwnUse);
        const rest = row.copies.length - running.length;
        return (
            <button
                aria-haspopup="dialog"
                onClick={e => onOpenInfo(row, e.currentTarget)}
                className={clsx(
                    'relative mx-auto flex items-center justify-center gap-1 max-w-full h-5 rounded-md text-xs after:absolute after:-inset-1.5',
                    showsUsers ? 'pl-2 pr-1 font-bold text-content' : 'text-soft hover:text-content',
                    showsUsers && (isWarning ? 'bg-warning/25 shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--warning)_65%,transparent)]' : 'bg-content/10 hover:bg-content/20'),
                )}
            >
                {showsUsers ? (
                    <>
                        <span className="truncate">{count > 0 ? `Used by ${count.toLocaleString()}` : 'Your own files'}</span>
                        {showsOwnUse ? <Files size={12} className="shrink-0 max-md:hidden" /> : <PlanPicture pkg={users[0]} privacy={privacy} iconSize={10} className="w-4 h-4 shrink-0 rounded max-md:hidden" />}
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
                    isOn && PICKED_PICTURE,
                    isThere && 'outline outline-4 outline-content/50 scale-[.94]',
                    !isOn && !isFixed && LIFTS_ON_HOVER,
                )}
            >
                <PlanPicture pkg={pkg} privacy={line.privacy} className={clsx('!block w-full h-full rounded-[inherit]', !isOn && !isThere && 'saturate-[.45] brightness-[.6] opacity-60')} />
                <PictureSheen />
                {!isFixed && <TileTick isOn={isOn} />}
                {isThere && <span className={clsx(STICKER, 'absolute z-[2] left-1 bottom-1.5 -rotate-[4deg]')}><Check size={12} strokeWidth={3.4} /><span className="max-md:hidden">Installed</span></span>}
                {!pkg.isEnabled && !pkg.online && !isThere && <DisabledSticker />}
                {sharedBy.length > 0 && <span className={clsx(STICKER, 'absolute z-[2] right-1 bottom-1.5 w-6 px-0 justify-center -rotate-[8deg]')}><Link2 size={12} /></span>}
            </button>
            {children}
            <b className={clsx(TILE_NAME, !isOn && !isThere && '!text-soft')}>{name}</b>
            <TileLine row={row} sharedBy={sharedBy} {...line} />
            {onTakeOut && !row.parent && <TakeOutButton name={name} onClick={() => onTakeOut(row)} />}
        </div>
    );
};
