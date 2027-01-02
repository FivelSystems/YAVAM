import { Button } from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { formatBytes } from '../../../utils/format';
import { RowPrivacy } from '../../library/components/DependencyRow';
import { countOf } from '../../../utils/countOf';
import { CleanupProgress } from '../useCleanupRun';
import { shownFileName } from '../../../utils/shownName';

interface CleanupProgressModalProps {
    progress: CleanupProgress | null;
    privacy: RowPrivacy;
    onClose: () => void;
}

/** Cannot be closed while files are being deleted, then says what happened to each of them. */
export const CleanupProgressModal = ({ progress, privacy, onClose }: CleanupProgressModalProps) => {
    const isDone = progress?.isDone ?? false;
    return (
        <Modal
            isOpen={progress !== null}
            onClose={() => { if (isDone) onClose(); }}
            showCloseButton={isDone}
            title={isDone ? 'Cleanup finished' : 'Cleaning up…'}
            footer={isDone && <Button onClick={onClose}>Close</Button>}
        >
            {progress && (
                <div className="grid gap-4">
                    {isDone ? (
                        <p role="status" className="text-sm text-soft">
                            {progress.deletedCount > 0 ? `${countOf(progress.deletedCount, 'file')} moved to the Recycle Bin, ${formatBytes(progress.deletedBytes, 1)}.` : 'No file was deleted.'}
                        </p>
                    ) : (
                        <>
                            <div role="progressbar" aria-label="Cleanup" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.current} className="h-2 rounded-full bg-raised overflow-hidden">
                                <div className="h-full bg-accent" style={{ width: `${(progress.current / progress.total) * 100}%` }} />
                            </div>
                            <p className="text-sm text-soft tabular-nums">{progress.current.toLocaleString()} of {countOf(progress.total, 'file')}</p>
                        </>
                    )}
                    {isDone && progress.skipped.length > 0 && (
                        <section aria-label="Left alone" className="grid gap-1">
                            <h3 className="text-sm font-semibold text-warning">{countOf(progress.skipped.length, 'file')} not deleted</h3>
                            <ul className="max-h-56 overflow-y-auto custom-scrollbar rounded-lg bg-canvas/50 divide-y divide-line/50">
                                {progress.skipped.map(({ fileName, reason }, index) => (
                                    <li key={index} className="px-3 py-2 text-xs">
                                        <span className="block text-content [overflow-wrap:anywhere]">{shownFileName(fileName, privacy)}</span>
                                        <span className="block text-muted">{reason}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                </div>
            )}
        </Modal>
    );
};
