import { Archive, Download, FolderInput, LucideIcon, Moon, Power, Trash2 } from 'lucide-react';
import { ActionMode, CopyReason, PlannedPackage, PlanRow } from '../../services/actions';
import { isHost } from '../../services/host';
import { countOf } from '../../utils/countOf';
import { listed } from '../../utils/listed';
import { NamePrivacy } from '../../utils/shownName';
import { isRunning, ownUseOf, runningCopies, usersLeft } from './planRows';

interface ModeWords {
    label: string;
    done: string;
    /** Theme colour of everything the action touches. */
    tone: string;
    Icon: LucideIcon;
    pickLibraries: string;
}

export const MODES: Record<ActionMode, ModeWords> = {
    enable: { label: 'Enable', done: 'enabled', tone: 'var(--go)', Icon: Power, pickLibraries: 'Enable in' },
    disable: { label: 'Disable', done: 'disabled', tone: 'var(--text-2)', Icon: Moon, pickLibraries: 'Disable in' },
    install: { label: 'Install', done: 'installed', tone: 'var(--accent)', Icon: FolderInput, pickLibraries: 'Install into' },
    download: { label: 'Download', done: 'saved', tone: 'var(--accent)', Icon: Download, pickLibraries: '' },
    delete: { label: 'Delete', done: 'moved to the Recycle Bin', tone: 'var(--danger)', Icon: Trash2, pickLibraries: 'Delete from' },
};

/** The computer has the files already, so "download" would mislead there. */
export const modeLabel = (mode: ActionMode) => (mode === 'download' && isHost() ? 'Save as ZIP' : MODES[mode].label);
export const modeIcon = (mode: ActionMode) => (mode === 'download' && isHost() ? Archive : MODES[mode].Icon);

export const REASONS: Record<CopyReason, string> = {
    '': '',
    'already-there': 'Already there',
    'already-enabled': 'Already on',
    'already-disabled': 'Already off',
    corrupt: 'Cannot be read',
    skipped: 'Skipped by you',
    used: 'Used by others',
    'not-permitted': 'Not allowed here',
    'adding-paused': 'Adding is paused here',
    'from-creator': 'Get it from its creator',
    'not-offered': 'Not on the VaM Hub at no cost right now',
    'own-files': 'Used by your own files',
    'own-files-unread': 'Your own files are not read yet',
};

export const countDependencies = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'dependency' : 'dependencies'}`;

type Named = Pick<PlannedPackage, 'packageName'> & { fileName?: string };
export const shownPlanName = (pkg: Named, { hidePackageNames }: NamePrivacy) => (hidePackageNames ? 'Hidden name' : pkg.packageName || pkg.fileName || '');

/** One sentence that says what the button does, kept in step with every option. */
export function describePlan(mode: ActionMode, rows: PlanRow[], nameOf: (library: string) => string): string {
    const running = rows.filter(isRunning);
    const picked = rows.filter(({ parent }) => !parent);
    if (running.length === 0) {
        const users = [picked.some(row => usersLeft(row).length > 0) && 'other packages', picked.some(ownUseOf) && 'your own files'].filter(Boolean).join(' and ');
        return users
            ? `Nothing to ${MODES[mode].label.toLowerCase()}: ${users} depend on ${picked.length === 1 ? 'it' : 'these'}.`
            : 'Nothing would change with these choices.';
    }
    const extra = running.filter(({ parent }) => parent).length;
    const own = running.length - extra;
    const what = [own > 0 && countOf(own, 'package'), extra > 0 && countDependencies(extra)].filter(Boolean).join(' and ');
    const where = listed([...new Set(runningCopies(running).map(({ copy }) => copy.library))].map(nameOf));
    switch (mode) {
        case 'download': return !isHost() && running.length === 1 ? 'Saves 1 package as it is.' : `Saves ${what} in one ZIP file.`;
        case 'enable': return `Turns on ${what} in ${where}, so VaM loads them.`;
        case 'disable': return `Turns off ${what} in ${where}. The files stay, but VaM stops loading them.`;
        case 'delete': return `Moves ${what} out of ${where} and into the Recycle Bin.`;
        case 'install': {
            const downloads = running.filter(row => row.package.online).length;
            if (downloads === 0) return `Copies ${what} into ${where}. The originals stay where they are.`;
            const copies = running.length - downloads;
            return `Downloads ${copies > 0 ? `${countOf(downloads, 'package')} and copies ${copies.toLocaleString()} you already have` : what} into ${where}.`;
        }
    }
}
