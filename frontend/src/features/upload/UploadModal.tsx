import { useState, useEffect, useMemo, useCallback } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { LibraryChecklist } from '../../components/ui/LibraryChecklist';
import Modal from '../../components/ui/Modal';
import { useToasts } from '../../context/ToastContext';
import { hostApp, isHost } from '../../services/host';
import { countOf } from '../../utils/countOf';
import { SettingError } from '../settings/components/SettingRow';
import { PlannedFile, planAdding } from './addPlan';
import { addToLibrary } from './addToLibrary';
import { UploadRejectedError, HTTP_UNAUTHORIZED, describeUploadFailure } from './uploadFailure';
import { DropHint, StagedFileRow } from './UploadParts';
import { AddResult, UploadResult } from './UploadResult';
import { useTargetChecks } from './useTargetChecks';

interface UploadModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Paths on the computer, or files from a browser. */
    initialFiles: (string | File)[];
    onAppendFiles: (files: (string | File)[]) => void;
    libraries: string[];
    initialLibrary: string;
    canAddTo: (library: string) => boolean;
    /** The game would not load what is added there. */
    isPaused?: (library: string) => boolean;
    nameOf: (library: string) => string;
    onSuccess: () => void;
}

interface StagedFile extends PlannedFile {
    /** The size of a path has to be asked for. */
    isSizeKnown: boolean;
}

const PACKAGE_FILE = /\.var(\.disabled)?$/i;

const stage = (original: string | File): StagedFile => typeof original === 'string'
    ? { id: original, original, name: original.split(/[/\\]/).pop() || original, size: 0, isSizeKnown: false }
    : { id: original.name + original.size, original, name: original.name, size: original.size, isSizeKnown: true };

export const UploadModal = ({ isOpen, onClose, initialFiles, onAppendFiles, libraries, initialLibrary, canAddTo, isPaused, nameOf, onSuccess }: UploadModalProps) => {
    const { addToast } = useToasts();
    const [queue, setQueue] = useState<StagedFile[]>([]);
    const [targets, setTargets] = useState<string[]>([]);
    const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
    const [result, setResult] = useState<AddResult | null>(null);
    const isAdding = progress !== null;

    const names = useMemo(() => queue.map(({ name }) => name), [queue]);
    const { checks, isChecking } = useTargetChecks(isOpen, targets, names);
    const { copies, skipped, problem } = useMemo(() => planAdding(queue, targets, checks, nameOf), [queue, targets, checks, nameOf]);
    const canAdd = !isChecking && !problem && copies.length > 0;

    const startOver = () => {
        setQueue([]);
        setResult(null);
    };

    // Only when it opens: a change to the libraries meanwhile must not empty the list.
    useEffect(() => {
        if (!isOpen) return;
        startOver();
        const first = [initialLibrary, ...libraries].find(library => library && canAddTo(library));
        setTargets(first ? [first] : []);
    }, [isOpen]);

    useEffect(() => {
        const unknown = queue.filter(({ isSizeKnown }) => !isSizeKnown).map(({ id }) => id);
        if (unknown.length === 0 || !isHost()) return;
        const setSizes = (details: { path: string; size: number }[]) => setQueue(previous => previous.map(file => (unknown.includes(file.id)
            ? { ...file, size: details.find(({ path }) => path === file.id)?.size ?? file.size, isSizeKnown: true }
            : file)));
        hostApp().GetFileDetails(unknown).then(setSizes).catch((error: unknown) => {
            console.error('Could not read the file sizes:', error);
            setSizes([]);
        });
    }, [queue]);

    const addFilesToQueue = useCallback((files: (string | File)[]) => {
        const packages = files.map(stage).filter(({ name }) => PACKAGE_FILE.test(name));
        if (packages.length < files.length) addToast(`${countOf(files.length - packages.length, 'file')} left out: only .var and .var.disabled files can be added`, 'error');
        setQueue(previous => {
            const known = new Set(previous.map(({ id }) => id));
            return [...previous, ...packages.filter(({ id }) => !known.has(id) && known.add(id))];
        });
    }, [addToast]);

    // Files dropped while others are being added wait for the next round.
    const isRoundClosed = isAdding || result !== null;
    const hasWaitingFiles = isRoundClosed && initialFiles.length > 0;
    useEffect(() => {
        if (isRoundClosed || initialFiles.length === 0) return;
        addFilesToQueue(initialFiles);
        onAppendFiles([]);
    }, [initialFiles, isRoundClosed, addFilesToQueue, onAppendFiles]);

    const addAll = async () => {
        const inLibrary = (library: string) => (targets.length > 1 ? ` (${nameOf(library)})` : '');
        const errors: string[] = [];
        let added = 0;
        let hasSessionEnded = false;
        setProgress({ current: 0, total: copies.length });
        for (const [index, { file, library }] of copies.entries()) {
            try {
                await addToLibrary(file.original, library);
                added++;
            } catch (error) {
                console.error(`Failed to add ${file.name}:`, error);
                const reason = describeUploadFailure(file.name, error) + inLibrary(library);
                errors.push(reason);
                // An expired session returns to the sign-in window; further files would only be refused too.
                hasSessionEnded = error instanceof UploadRejectedError && error.status === HTTP_UNAUTHORIZED;
                if (hasSessionEnded) break;
                addToast(reason, 'error');
            }
            setProgress({ current: index + 1, total: copies.length });
        }
        if (copies.length > 1 && added === 0 && !hasSessionEnded) addToast('None of the files were uploaded.', 'error');
        setProgress(null);
        setResult({ added, libraryCount: targets.length, skipped: skipped.map(({ file, library }) => file.name + inLibrary(library)), errors });
    };

    const close = () => {
        if (isAdding) return;
        if (result) onSuccess();
        onAppendFiles([]);
        onClose();
    };
    const continueWithWaiting = () => {
        onSuccess();
        startOver();
    };

    const percent = progress ? Math.round((progress.current / progress.total) * 100) : 0;
    const title = result ? (result.added > 0 ? 'Files added' : 'Nothing was added') : isAdding ? 'Adding files…' : queue.length > 0 ? `Add ${countOf(queue.length, 'file')}` : 'Add files';
    const options = libraries.map(path => ({
        path, name: nameOf(path), title: isHost() ? path : undefined, isDisabled: !canAddTo(path),
        note: isPaused?.(path) ? 'Adding is paused: VaM does not load this folder' : !canAddTo(path) ? 'No changes from this device' : path === initialLibrary ? 'Open now' : '',
    }));

    return (
        <Modal
            isOpen={isOpen}
            onClose={close}
            isPersistent={queue.length > 0}
            showCloseButton={!isAdding}
            size="lg"
            title={title}
            Icon={Upload}
            tone={result?.errors.length ? 'warning' : 'accent'}
            footer={isAdding ? undefined : result ? <Button onClick={hasWaitingFiles ? continueWithWaiting : close}>{hasWaitingFiles ? 'Continue with the new files' : 'Done'}</Button> : (
                <>
                    <Button variant="secondary" onClick={close}>Cancel</Button>
                    <Button onClick={addAll} disabled={!canAdd}>{copies.length > 0 ? `Add ${countOf(copies.length, 'file')}` : 'Nothing to add'}</Button>
                </>
            )}
        >
            {result ? (
                <UploadResult result={result} />
            ) : progress ? (
                <div className="grid gap-3 py-4 text-sm text-soft">
                    <div role="progressbar" aria-label="Adding files" aria-valuenow={percent} className="h-2 rounded bg-raised overflow-hidden">
                        <div className="h-full bg-accent transition-all duration-300 ease-out" style={{ width: `${percent}%` }} />
                    </div>
                    <p>{progress.current} of {countOf(progress.total, 'file')}</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 text-sm text-soft">
                    <DropHint onChoose={addFilesToQueue} />
                    <LibraryChecklist label="Add to" options={options} selected={targets} onChange={setTargets} />
                    <ul className="grid grid-cols-1 gap-1">
                        {queue.map(file => (
                            <StagedFileRow
                                key={file.id} name={file.name} size={file.size} targetCount={targets.length}
                                newIn={copies.filter(copy => copy.file.id === file.id).length}
                                onRemove={() => setQueue(previous => previous.filter(({ id }) => id !== file.id))}
                            />
                        ))}
                    </ul>
                    {problem && !isChecking && <SettingError>{problem}</SettingError>}
                </div>
            )}
        </Modal>
    );
};
