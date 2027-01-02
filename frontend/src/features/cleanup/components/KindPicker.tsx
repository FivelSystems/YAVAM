import { Trash2 } from 'lucide-react';
import { ToneCards } from '../../../components/ui/ToneCards';
import { CleanupKind } from '../../../types';
import { countOf } from '../../../utils/countOf';
import { formatBytes } from '../../../utils/format';
import { Finding } from '../cleanupFindings';
import { CLEANUP_KINDS } from '../kinds';
import { CleanupSelection } from '../useCleanupSelection';

interface KindPickerProps {
    selection: CleanupSelection;
    libraryName: string;
    active: CleanupKind;
    onPick: (kind: CleanupKind) => void;
}

const sizeOf = (found: Finding[]) => formatBytes(found.reduce((sum, { pkg }) => sum + pkg.size, 0), 1);

/** The kinds of things that could go. */
export const KindPicker = ({ selection: { findings: { byKind, duplicateSets }, isPicked, online }, libraryName, active, onPick }: KindPickerProps) => {
    const unknownOnline = online.result ? '' : online.isOnline === false ? 'Needs a connection' : online.error ? 'Could not check' : 'Checking…';
    const describe = (kind: CleanupKind) => {
        const found = byKind[kind];
        if (kind === 'online' && unknownOnline) return unknownOnline;
        if (found.length === 0) return 'Nothing found';
        // One copy of each package has to stay, so only the others count.
        if (kind === 'duplicate') return `${countOf(duplicateSets.length, 'package')} · ${sizeOf(duplicateSets.flatMap(({ copies }) => copies.slice(1)))}`;
        return `${countOf(found.length, 'file')} · ${sizeOf(found)}`;
    };
    return (
        <ToneCards
            title={`What could go from ${libraryName}`}
            hidesTitleOnPhone
            chosen={active}
            onChoose={onPick}
            cards={CLEANUP_KINDS.map(({ id, label, Icon, tone }) => {
                const picked = byKind[id].filter(isPicked).length;
                const unknown = id === 'online' && unknownOnline;
                return { id, label, Icon, tone, picked, PickedIcon: Trash2, text: describe(id), ariaLabel: `${label}, ${unknown || `${countOf(byKind[id].length, 'file')}, ${picked.toLocaleString()} to delete`}` };
            })}
        />
    );
};
