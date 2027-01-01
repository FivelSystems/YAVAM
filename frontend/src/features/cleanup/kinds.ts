import { Copy, FileWarning, History, LucideIcon } from 'lucide-react';
import { CleanupKind } from '../../types';

interface KindDetails {
    id: CleanupKind;
    label: string;
    Icon: LucideIcon;
    iconClass: string;
    help: string;
}

/** In the order they are shown and cleaned up. */
export const CLEANUP_KINDS: KindDetails[] = [
    { id: 'duplicate', label: 'Duplicates', Icon: Copy, iconClass: 'text-purple-400', help: 'Press a copy to keep or delete it. The ones you keep stay in their folder.' },
    { id: 'obsolete', label: 'Old versions', Icon: History, iconClass: 'text-yellow-400', help: 'You have a newer version of these. Ones that may still be needed start unticked.' },
    { id: 'corrupt', label: 'Corrupt', Icon: FileWarning, iconClass: 'text-red-400', help: 'These files cannot be read, so VaM will not load them.' },
];

/** "1 file", "1,234 files". */
export const countOf = (total: number, noun: string) => `${total.toLocaleString()} ${noun}${total === 1 ? '' : 's'}`;
