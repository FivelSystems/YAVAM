import { ReactNode, useMemo } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { AnchoredMenu } from '../../../components/ui/AnchoredMenu';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Button } from '../../../components/ui/Button';
import { useLibraryContext } from '../../../context/LibraryContext';
import { useIsPhone } from '../../../hooks/useIsPhone';
import { ActionMode, PlanCopy, PlannedPackage, PlanRow } from '../../../services/actions';
import { countOf } from '../../../utils/countOf';
import { formatBytes } from '../../../utils/format';
import { CardPrivacy } from '../../library/components/card/cardTypes';
import { OwnFileRows } from '../../own-files/OwnFileRows';
import { modeLabel, MODES, REASONS, shownPlanName } from '../actionWords';
import { countUsersLeft, hasSeveralCopies, isRunning, ownUseOf, usersLeft } from '../planRows';
import { PlanPicture } from './PlanPicture';

interface PackageInfoProps {
    row: PlanRow;
    /** Picked packages that use it. Shown when nothing outside the action does. */
    sharedBy: PlannedPackage[];
    anchor: { x: number; y: number };
    /** Pressing it again closes the panel. */
    trigger: HTMLElement;
    mode: ActionMode;
    privacy: CardPrivacy;
    onToggle: (row: PlanRow) => void;
    onToggleCopy: (copy: PlanCopy) => void;
    onClose: () => void;
}

/** Who uses a package and which of its copies take part. Stays open, because several copies can be picked. */
export const PackageInfo = ({ row, sharedBy, anchor, trigger, mode, privacy, onToggle, onToggleCopy, onClose }: PackageInfoProps) => {
    const { nameOf, libraryOf } = useLibraryContext();
    const isPhone = useIsPhone();
    const triggerRef = useMemo(() => ({ current: trigger }), [trigger]);
    const name = shownPlanName(row.package, privacy);
    const left = usersLeft(row);
    const ownUse = ownUseOf(row);
    const users = left.length > 0 ? left : ownUse ? [] : sharedBy;
    const total = left.length > 0 ? countUsersLeft(row) : users.length;
    const picksCopies = hasSeveralCopies(row);
    const isOn = isRunning(row);
    const they = total === 1 ? 'This package' : `These ${total.toLocaleString()} packages`;
    const needing = [total > 0 && they.toLowerCase(), ownUse && 'your own files'].filter(Boolean).join(' and ');
    const isOneNeeding = total === 1 && !ownUse;

    const explanation = users.length === 0 && !ownUse ? `${formatBytes(row.package.size, 1)} each`
        : left.length === 0 && !ownUse ? `${they} in this list ${total === 1 ? 'depends' : 'depend'} on it`
        : isOn ? `${needing.charAt(0).toUpperCase()}${needing.slice(1)} will stop working properly without it`
        : `Not included, because ${needing} ${isOneNeeding ? 'depends' : 'depend'} on it`;
    const describe = (copy: PlanCopy) => {
        if (copy.state === 'run') return mode === 'download' ? 'Goes into the file' : `Will be ${MODES[mode].done}`;
        if (copy.userCount > 0) return `Used by ${countOf(copy.userCount, 'package')} here`;
        return REASONS[copy.reason] || 'Not included';
    };

    const body: ReactNode = (
        <div className="grid gap-1 max-md:px-3 max-md:pb-4 max-md:overflow-y-auto">
            <div className="px-3 pt-1 pb-1.5">
                {!isPhone && <b className="block font-display text-[15px] font-medium text-content [overflow-wrap:anywhere]">{name}</b>}
                <small className="block text-[13px] leading-[17px] font-medium text-soft">{explanation}</small>
            </div>
            {ownUse && <div className="px-3 max-h-72 overflow-y-auto custom-scrollbar"><OwnFileRows use={ownUse} privacy={privacy} /></div>}
            {users.length > 0 && (
                <ul className="grid gap-0.5 max-h-72 overflow-y-auto custom-scrollbar">
                    {users.map(user => (
                        <li key={user.filePath || user.packageName} className="flex items-center gap-3 px-3 py-1.5">
                            <PlanPicture pkg={user} privacy={privacy} className="w-[52px] h-[52px] shrink-0 rounded-lg shadow-picture" />
                            <span className="min-w-0">
                                <b className="block font-display text-[15px] leading-5 font-medium text-content [overflow-wrap:anywhere]">{shownPlanName(user, privacy)}</b>
                                <small className="block text-xs font-medium text-soft">{[!privacy.hideCreatorNames && user.creator, `version ${user.version}`, user.filePath && nameOf(libraryOf(user.filePath))].filter(Boolean).join(' · ')}</small>
                            </span>
                        </li>
                    ))}
                    {total > users.length && <li className="px-3 py-1 text-[13px] font-medium text-soft">And {(total - users.length).toLocaleString()} more</li>}
                </ul>
            )}
            {picksCopies && (
                <>
                    {(users.length > 0 || ownUse) && <h4 className="px-3 pt-2 text-[13px] text-soft">Copies</h4>}
                    {row.copies.map(copy => {
                        const isCopyOn = copy.state === 'run';
                        return (
                            <button key={copy.key} role="checkbox" aria-checked={isCopyOn} disabled={copy.state === 'locked'} onClick={() => onToggleCopy(copy)} className="flex items-center gap-3 min-h-[46px] px-3 py-1.5 rounded-lg text-left enabled:hover:bg-content/10 disabled:opacity-50">
                                <span aria-hidden="true" className={clsx('w-[22px] h-[22px] shrink-0 grid place-items-center rounded-md', isCopyOn ? 'bg-accent text-accent-ink' : 'border-2 border-line-strong')}>{isCopyOn && <Check size={13} strokeWidth={3} />}</span>
                                <span className="min-w-0">
                                    <b className="block truncate text-content">{[nameOf(copy.library), copy.folder].filter(Boolean).join(' / ')}</b>
                                    <small className="block text-[13px] leading-4 font-medium text-soft">{describe(copy)}</small>
                                </span>
                            </button>
                        );
                    })}
                </>
            )}
            {(left.length > 0 || ownUse) && !picksCopies && (
                <Button variant={isOn ? 'secondary' : 'danger'} className="mx-1 mt-1.5" onClick={() => { onToggle(row); onClose(); }}>{isOn ? 'Leave it out' : `${modeLabel(mode)} it anyway`}</Button>
            )}
        </div>
    );

    if (isPhone) return <BottomSheet isOpen title={name} onClose={onClose}>{body}</BottomSheet>;
    return <AnchoredMenu anchor={anchor} onClose={onClose} triggerRef={triggerRef} role="dialog" ariaLabel={`About ${name}`} className="w-80">{body}</AnchoredMenu>;
};
