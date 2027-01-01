import { Copy, DownloadCloud, FileWarning, History, LucideIcon } from 'lucide-react';
import { CleanupKind } from '../../types';

interface KindDetails {
    id: CleanupKind;
    label: string;
    Icon: LucideIcon;
    /** Theme colour of everything about this kind. */
    tone: string;
    help: string;
}

/** In the order they are shown and cleaned up. */
export const CLEANUP_KINDS: KindDetails[] = [
    { id: 'duplicate', label: 'Duplicates', Icon: Copy, tone: 'var(--duplicate)', help: 'Press a copy to keep or delete it. The ones you keep stay in their folder.' },
    { id: 'obsolete', label: 'Old versions', Icon: History, tone: 'var(--warning)', help: 'You have a newer version of these. Ones that may still be needed start unticked.' },
    { id: 'corrupt', label: 'Corrupt', Icon: FileWarning, tone: 'var(--danger)', help: 'These files cannot be read, so VaM will not load them.' },
    { id: 'online', label: 'Available online', Icon: DownloadCloud, tone: 'var(--accent)', help: 'Delete these to free up space. They are healthy, and the VaM Hub has the same version to download again at no cost. Each file is compared with the Hub’s right before it goes, and kept if anything differs. Nothing here is ticked for you.' },
];
