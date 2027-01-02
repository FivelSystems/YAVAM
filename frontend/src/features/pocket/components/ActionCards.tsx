import { CSSProperties } from 'react';
import clsx from 'clsx';
import { ActionMode, PlanRow } from '../../../services/actions';
import { isHost } from '../../../services/host';
import { formatBytes } from '../../../utils/format';
import { modeIcon, modeLabel, MODES } from '../actionWords';

interface ActionCardsProps {
    rows: PlanRow[];
    chosen: ActionMode | null;
    /** What this device may do somewhere. The others are not offered. */
    allowed: ActionMode[];
    onChoose: (mode: ActionMode) => void;
}

interface Offer {
    text: string;
    isUseless?: boolean;
}

/** What each action would do to these packages, before one is picked. */
function describeActions(rows: PlanRow[]): Record<ActionMode, Offer> {
    const local = rows.map(row => row.package).filter(({ online }) => !online);
    const usable = local.filter(({ isCorrupt }) => !isCorrupt);
    const on = usable.filter(({ isEnabled }) => isEnabled).length;
    const off = usable.length - on;
    const size = formatBytes(local.reduce((sum, pkg) => sum + pkg.size, 0), 1);
    const isSingle = rows.length === 1;
    const offers: Record<ActionMode, Offer> = {
        enable: { text: !off ? 'All of them are already on' : on ? `Turns on ${off}, ${on} already on` : isSingle ? 'Turns it on' : `Turns on all ${off}`, isUseless: !off },
        disable: { text: !on ? 'All of them are already off' : off ? `Turns off ${on}, ${off} already off` : isSingle ? 'Turns it off' : `Turns off all ${on}`, isUseless: !on },
        install: { text: local.length > 0 ? `Copies ${isSingle ? 'it' : 'them'} into other libraries` : `Downloads ${isSingle ? 'it' : 'them'} into your libraries` },
        download: { text: isHost() ? 'Puts copies into one file' : `Saves ${size} to this device` },
        delete: { text: `Moves ${size} to the Recycle Bin` },
    };
    if (local.length === 0) {
        for (const mode of ['enable', 'disable', 'download', 'delete'] as const) offers[mode] = { text: 'Not installed yet', isUseless: true };
    }
    return offers;
}

/** The question the window asks. Each card already says what it would do to these packages. */
export const ActionCards = ({ rows, chosen, allowed, onChoose }: ActionCardsProps) => {
    const offers = describeActions(rows);
    return (
        <div className="grid gap-1.5 max-md:sticky max-md:top-0 max-md:z-10 max-md:px-2.5 max-md:pb-2 max-md:bg-surface max-md:border-b max-md:border-line/60">
            <h3 id="pocket-question" className={clsx('px-1 pb-1 text-sm text-soft', chosen && 'max-md:hidden')}>{chosen ? 'Do this with them' : 'What do you want to do with them?'}</h3>
            <div role="radiogroup" aria-labelledby="pocket-question" className="grid gap-1.5 max-md:grid-flow-col max-md:auto-cols-fr max-md:gap-1">
                {allowed.map(mode => {
                    const Icon = modeIcon(mode);
                    const isChosen = chosen === mode;
                    const { text, isUseless } = offers[mode];
                    return (
                        <button
                            key={mode}
                            role="radio"
                            aria-checked={isChosen}
                            disabled={isUseless}
                            style={{ '--tone': MODES[mode].tone } as CSSProperties}
                            onClick={() => onChoose(mode)}
                            className={clsx(
                                'group flex items-center gap-3 px-2.5 py-[7px] rounded-xl text-left transition-transform duration-200 ease-spring enabled:active:scale-[.96] disabled:opacity-45',
                                'max-md:flex-col max-md:gap-1 max-md:px-0.5 max-md:py-2 max-md:text-center md:[@media(max-height:819px)]:py-1',
                                isChosen
                                    ? 'text-status-ink bg-[linear-gradient(color-mix(in_srgb,var(--tone)_78%,white),var(--tone))] shadow-[inset_0_1.5px_0_rgb(255_255_255_/_.5),0_4px_0_color-mix(in_srgb,var(--tone)_62%,black)]'
                                    : 'text-content enabled:hover:bg-[color-mix(in_srgb,var(--tone)_12%,var(--raised))]',
                            )}
                        >
                            <span className={clsx('w-9 h-9 shrink-0 grid place-items-center rounded-full', isChosen ? 'bg-white/30' : 'text-[var(--tone)] bg-[color-mix(in_srgb,var(--tone)_18%,transparent)]')}><Icon size={20} /></span>
                            <span className="min-w-0 max-w-full">
                                <b className="block font-display text-sm leading-[19px] font-medium max-md:text-xs max-md:truncate">{modeLabel(mode)}</b>
                                <small className={clsx('block text-xs leading-4 max-md:hidden md:[@media(max-height:819px)]:hidden', !isChosen && 'text-soft')}>{text}</small>
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
