import { ToneCards } from '../../../components/ui/ToneCards';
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
        <ToneCards
            title={chosen ? 'Do this with them' : 'What do you want to do with them?'}
            hidesTitleOnPhone={chosen !== null}
            chosen={chosen}
            onChoose={onChoose}
            cards={allowed.map(mode => ({ id: mode, label: modeLabel(mode), Icon: modeIcon(mode), tone: MODES[mode].tone, text: offers[mode].text, isDisabled: offers[mode].isUseless }))}
        />
    );
};
