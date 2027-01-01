import { Copy, DownloadCloud, FileWarning, History, LucideIcon } from 'lucide-react';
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
    { id: 'duplicate', label: 'Duplicates', Icon: Copy, iconClass: 'text-duplicate', help: 'Press a copy to keep or delete it. The ones you keep stay in their folder.' },
    { id: 'obsolete', label: 'Old versions', Icon: History, iconClass: 'text-warning', help: 'You have a newer version of these. Ones that may still be needed start unticked.' },
    { id: 'corrupt', label: 'Corrupt', Icon: FileWarning, iconClass: 'text-danger', help: 'These files cannot be read, so VaM will not load them.' },
    { id: 'online', label: 'Free online', Icon: DownloadCloud, iconClass: 'text-accent-text', help: 'Healthy packages that the VaM Hub offers for free in the same version. Nothing here is ticked for you.' },
];
