import { AlertTriangle } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { formatBytes } from '../../../utils/format';
import { RowPrivacy } from '../../library/components/DependencyRow';
import { folderOf, packageFileId, PlannedRemoval } from '../cleanupFindings';
import { CLEANUP_KINDS, countOf } from '../kinds';
import { MAIN_FOLDER_LABEL } from './KeepRulePicker';
import { shownFileName } from './shownName';

const Warning = ({ children }: { children: React.ReactNode }) => (
    <p className="flex items-start gap-2.5 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-sm text-yellow-200">
        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-yellow-400" /><span>{children}</span>
    </p>
);

interface CleanupReviewModalProps {
    removals: PlannedRemoval[] | null;
    libraryPath: string;
    libraryLabel: string;
    privacy: RowPrivacy;
    onConfirm: () => void;
    onClose: () => void;
}

/** The last look before deleting: every file, where it is, and what stays instead of it. */
export const CleanupReviewModal = ({ removals, libraryPath, libraryLabel, privacy, onConfirm, onClose }: CleanupReviewModalProps) => {
    const planned = removals ?? [];
    const bytes = planned.reduce((sum, { finding }) => sum + finding.pkg.size, 0);
    const lost = new Set(planned.filter(({ finding, keeper }) => finding.kind !== 'corrupt' && !keeper).map(({ finding }) => packageFileId(finding.pkg))).size;
    const switchedOff = new Set(planned.filter(({ finding, keeper }) => finding.pkg.isEnabled && keeper && !keeper.isEnabled).map(({ keeper }) => keeper!.filePath)).size;
    const renamed = new Set(planned.filter(({ finding, keeper }) => finding.kind === 'duplicate' && keeper && packageFileId(finding.pkg) !== packageFileId(keeper)).map(({ keeper }) => keeper!.filePath)).size;
    const placeOf = (pkg: PlannedRemoval['finding']['pkg']) => folderOf(pkg, libraryPath) || MAIN_FOLDER_LABEL;
    const describe = ({ finding, keeper }: PlannedRemoval) => {
        if (finding.kind === 'corrupt') return 'Cannot be read';
        if (!keeper) return 'Nothing stays instead';
        return finding.kind === 'duplicate' ? `Stays in: ${placeOf(keeper)}` : `v${keeper.meta.version} stays`;
    };

    return (
        <Modal
            isOpen={removals !== null}
            onClose={onClose}
            size="lg"
            title={`Delete ${countOf(planned.length, 'file')}?`}
            description={`From ${libraryLabel}, ${formatBytes(bytes, 1)}`}
            footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={onConfirm}>Delete {countOf(planned.length, 'file')}</Button></>}
        >
            <div className="grid gap-4">
                <p className="text-sm text-gray-400">They go to the Recycle Bin. The space is free once you empty it. Each file is checked again first, and left alone if it changed.</p>
                {lost > 0 && <Warning>{countOf(lost, 'package')} will have no copy left in this library.</Warning>}
                {switchedOff > 0 && <Warning>{countOf(switchedOff, 'package')} will only be left as a disabled file, so VaM will stop loading {switchedOff === 1 ? 'it' : 'them'}.</Warning>}
                {renamed > 0 && <Warning>{countOf(renamed, 'package')} will only be left under another file name, so VaM may not find {renamed === 1 ? 'it' : 'them'}.</Warning>}
                {CLEANUP_KINDS.map(({ id, label }) => {
                    const ofKind = planned.filter(({ finding }) => finding.kind === id);
                    return ofKind.length > 0 && (
                        <section key={id} aria-label={label} className="grid gap-1">
                            <h3 className="text-sm font-semibold text-gray-200">{label} <span className="font-normal text-gray-500">{ofKind.length.toLocaleString()}</span></h3>
                            <ul className="max-h-48 overflow-y-auto custom-scrollbar rounded-lg bg-gray-900/50 divide-y divide-gray-700/50">
                                {ofKind.map(removal => (
                                    <li key={removal.finding.pkg.filePath} className="px-3 py-2 text-xs">
                                        <span className="block text-gray-200 [overflow-wrap:anywhere]">{shownFileName(removal.finding.pkg.fileName, privacy)}</span>
                                        <span className="block text-gray-500">{placeOf(removal.finding.pkg)} · {describe(removal)}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    );
                })}
            </div>
        </Modal>
    );
};
