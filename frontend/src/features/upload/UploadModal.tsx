import { useState, useEffect, useMemo, useCallback } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { useToasts } from '../../context/ToastContext';
import { UploadResult } from './UploadResult';
import { fetchWithAuth } from '../../services/api';
import { countOf } from '../../utils/countOf';
import { formatBytes } from '../../utils/format';
import { SettingError } from '../settings/components/SettingRow';
import { DropHint, StagedFileRow, TargetChoice } from './UploadParts';
import { UploadRejectedError, HTTP_UNAUTHORIZED, describeUploadFailure } from './uploadFailure';
import { addToLibrary } from './addToLibrary';

interface UploadModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialFiles: (string | File)[]; // Path (Desktop) or File (Web)
    onAppendFiles: (files: (string | File)[]) => void;
    libraries: string[];
    initialLibrary: string; // Default lib
    nameOf: (library: string) => string;
    onSuccess: () => void;
}



export const UploadModal = ({ isOpen, onClose, initialFiles, onAppendFiles, libraries, initialLibrary, nameOf, onSuccess }: UploadModalProps) => {

    interface StagedFile {
        id: string; // Unique ID
        original: string | File;
        name: string;
        size: number;
        status: 'pending' | 'uploading' | 'done' | 'error';
        isDuplicate?: boolean;
        sizeChecked?: boolean; // Track if we've attempted to fetch size (Desktop)
    }

    const [queue, setQueue] = useState<StagedFile[]>([]);
    const [loading, setLoading] = useState(false);
    const { addToast } = useToasts();

    // Destination Picker
    const [selectedLib, setSelectedLib] = useState(initialLibrary);

    const [diskSpace, setDiskSpace] = useState<{ free: number, total: number } | null>(null);
    const [isCheckingSpace, setIsCheckingSpace] = useState(false);

    const [installProgress, setInstallProgress] = useState<{ current: number, total: number } | null>(null);
    const [finishedResult, setFinishedResult] = useState<{ added: number, skipped: string[], errors: string[] } | null>(null);

    // Sync selectedLib on Open & Clear Queue
    useEffect(() => {
        if (isOpen) {
            setQueue([]); // Clear previous queue (except if initialFiles catches up later)
            setInstallProgress(null); // Reset progress
            setFinishedResult(null);

            if (initialLibrary) {
                setSelectedLib(initialLibrary);
            } else if (libraries.length > 0 && !selectedLib) {
                // Fallback to first library if active is empty
                setSelectedLib(libraries[0]);
            }
        }
    }, [isOpen, initialLibrary, libraries]);

    // Fetch File Sizes (Desktop Mode)
    useEffect(() => {
        // @ts-ignore
        if (!window.go) return;

        const pending = queue.filter(q => !q.sizeChecked && typeof q.original === 'string');
        if (pending.length === 0) return;

        const paths = pending.map(q => q.original as string);

        // @ts-ignore
        window.go.main.App.GetFileDetails(paths).then((details: any[]) => {
            setQueue(prev => prev.map(q => {
                // Find matching detail (using path)
                // Note: Paths normalized by backend might differ in slash?
                // Backend GetFileDetails returns exactly what it found via os.Stat(path).
                const detail = details.find(d => d.path === q.original);
                if (detail) {
                    return { ...q, size: detail.size, sizeChecked: true };
                }
                // If not found, mark checked anyway to prevent loop
                // Only mark checked if it was one of the pending ones
                if (pending.some(p => p.id === q.id)) {
                    return { ...q, sizeChecked: true };
                }
                return q;
            }));
        }).catch((err: any) => {
            console.error("Failed to fetch file details", err);
            // Prevent infinite loop on error by marking processed
            setQueue(prev => prev.map(q => pending.some(p => p.id === q.id) ? { ...q, sizeChecked: true } : q));
        });

    }, [queue]);

    // Check Space & Collisions
    const checkContext = async () => {
        if (!isOpen || !selectedLib) return;
        setIsCheckingSpace(true);
        setDiskSpace(null);

        try {
            // 1. Check Spaces
            // @ts-ignore
            if (window.go) {
                console.log("[UploadModal:Desktop] Getting Disk Space for:", selectedLib);
                // @ts-ignore
                const info = await window.go.main.App.GetDiskSpace(selectedLib);
                console.log("[UploadModal:Desktop] Disk Space Result:", info);
                setDiskSpace(info);
            } else {
                console.log("[UploadModal] Checking disk space for:", selectedLib);
                const res = await fetchWithAuth(`/api/disk-space?path=${encodeURIComponent(selectedLib)}`);
                console.log("[UploadModal] Disk space response:", res.status, res.statusText);
                if (res.ok) {
                    const data = await res.json();
                    setDiskSpace(data);
                } else {
                    console.error("[UploadModal] Disk space fetch failed:", await res.text());
                }
            }

            // 2. Check Collisions (Light Scan)
            if (queue.length > 0) {
                const fileNames = queue.map(f => f.name);
                let collisions: string[] = [];

                // @ts-ignore
                if (window.go) {
                    // @ts-ignore
                    collisions = await window.go.main.App.CheckCollisions(fileNames, selectedLib);
                } else {
                    const res = await fetchWithAuth("/api/scan/collisions", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ files: fileNames, path: selectedLib })
                    });
                    if (res.ok) {
                        const data = await res.json();
                        collisions = data.collisions || [];
                    } else {
                        console.error("[UploadModal] Collision check failed");
                    }
                }
                if (collisions && collisions.length > 0) {
                    setQueue(prev => prev.map(f => ({
                        ...f,
                        isDuplicate: collisions.includes(f.name)
                    })));
                } else {
                    setQueue(prev => prev.map(f => ({ ...f, isDuplicate: false })));
                }
            }

        } catch (e) {
            console.error("Context check failed", e);
        } finally {
            setIsCheckingSpace(false);
        }
    };

    // Trigger check on dependency change
    useEffect(() => {
        checkContext();
    }, [isOpen, selectedLib, queue.length]);

    // Helper to add files to queue
    const addFilesToQueue = useCallback((files: (string | File)[]) => {
        if (files.length === 0) return;

        let blockedCount = 0;

        const validFiles = files.filter(f => {
            const name = f instanceof File ? f.name : (f as string);
            const lower = name.toLowerCase();
            // Allow .var AND .var.disabled
            const isValid = lower.endsWith('.var') || lower.endsWith('.var.disabled');
            if (!isValid) blockedCount++;
            return isValid;
        });

        if (blockedCount > 0) {
            addToast(`Skipped ${blockedCount} invalid files (only .var & .var.disabled allowed)`, "error");
        }

        if (validFiles.length === 0) return;

        setQueue(prev => {
            const processedIds = new Set(prev.map(q => q.id));
            const newFiles: StagedFile[] = [];

            validFiles.forEach(f => {
                const isFileObj = f instanceof File;
                const id = isFileObj ? (f as File).name + (f as File).size : (f as string);

                // Check against existing AND currently processing batch
                if (processedIds.has(id)) return;

                processedIds.add(id); // Mark as seen

                newFiles.push({
                    id,
                    original: f,
                    name: isFileObj ? (f as File).name : (f as string).split(/[/\\]/).pop() || (f as string),
                    size: isFileObj ? (f as File).size : 0,
                    status: 'pending' as const,
                    isDuplicate: false,
                    sizeChecked: isFileObj // Web files are already checked (we have size)
                });
            });

            return [...prev, ...newFiles];
        });
    }, [addToast]);

    // Listen to initial internal drops (passed via props)
    useEffect(() => {
        if (initialFiles.length > 0) {
            addFilesToQueue(initialFiles);
            onAppendFiles([]); // Clear parent buffer
        }
    }, [initialFiles, addFilesToQueue, onAppendFiles]);

    // Calculated Stats
    const totalSize = useMemo(() => queue.reduce((acc, f) => acc + f.size, 0), [queue]);
    const duplicateCount = useMemo(() => queue.filter(f => f.isDuplicate).length, [queue]);
    const validCount = queue.length - duplicateCount;

    // Safety Checks
    const isSpaceCritical = diskSpace ? (diskSpace.free < totalSize) : true;
    const isSpaceUnavailable = !diskSpace;
    const canInstall = !isSpaceUnavailable && !isSpaceCritical && validCount > 0;

    const handleInstall = async () => {
        if (!canInstall || !selectedLib) return;
        setLoading(true);

        const toInstall = queue.filter(f => !f.isDuplicate);
        setInstallProgress({ current: 0, total: toInstall.length });

        let successCount = 0;
        const failDetails: string[] = [];
        let sessionEnded = false;
        for (const [index, file] of toInstall.entries()) {
            const setStatus = (status: StagedFile['status']) =>
                setQueue(prev => prev.map(queued => (queued.id === file.id ? { ...queued, status } : queued)));
            try {
                setStatus('uploading');
                await addToLibrary(file.original, selectedLib);
                successCount++;
                setStatus('done');
            } catch (error) {
                console.error(`Failed to add ${file.name}:`, error);
                const reason = describeUploadFailure(file.name, error);
                failDetails.push(reason);
                setStatus('error');

                // An expired session returns to the sign-in modal; further files would only be refused too.
                if (error instanceof UploadRejectedError && error.status === HTTP_UNAUTHORIZED) {
                    sessionEnded = true;
                    break;
                }
                addToast(reason, 'error');
            }
            setInstallProgress({ current: index + 1, total: toInstall.length });
        }
        if (toInstall.length > 1 && successCount === 0 && !sessionEnded) {
            addToast('None of the files were uploaded.', 'error');
        }
        setLoading(false);

        // Finalize Result
        const skippedFiles = queue.filter(f => f.isDuplicate).map(f => f.name);

        setFinishedResult({
            added: successCount,
            skipped: skippedFiles,
            errors: failDetails,
        });
    };

    const removeFile = (id: string) => {
        setQueue(prev => prev.filter(f => f.id !== id));
    };
    const finish = () => {
        onSuccess();
        onClose();
    };
    const close = () => {
        if (loading) return;
        if (finishedResult) finish();
        else onClose();
    };

    const problem = validCount === 0 || isCheckingSpace ? ''
        : isSpaceUnavailable ? 'This library cannot be reached right now.'
            : isSpaceCritical ? `Not enough space: ${formatBytes(diskSpace.free)} free, ${formatBytes(totalSize)} needed.` : '';
    const percent = installProgress ? Math.round((installProgress.current / installProgress.total) * 100) : 0;
    const title = finishedResult ? (finishedResult.added > 0 ? 'Files added' : 'Nothing was added') : loading ? 'Adding files…' : queue.length > 0 ? `Add ${countOf(queue.length, 'file')}` : 'Add files';

    return (
        <Modal
            isOpen={isOpen}
            onClose={close}
            showCloseButton={!loading}
            size="lg"
            title={title}
            Icon={Upload}
            tone={finishedResult?.errors.length ? 'warning' : 'accent'}
            footer={loading ? undefined : finishedResult ? <Button onClick={finish}>Done</Button> : (
                <>
                    <Button variant="secondary" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleInstall} disabled={!canInstall}>{validCount > 0 ? `Add ${countOf(validCount, 'file')}` : 'Nothing to add'}</Button>
                </>
            )}
        >
            {finishedResult ? (
                <UploadResult {...finishedResult} />
            ) : loading ? (
                <div className="grid gap-3 py-4 text-sm text-soft">
                    <div role="progressbar" aria-label="Adding files" aria-valuenow={percent} className="h-2 rounded bg-raised overflow-hidden">
                        <div className="h-full bg-accent transition-all duration-300 ease-out" style={{ width: `${percent}%` }} />
                    </div>
                    <p>{installProgress?.current ?? 0} of {countOf(installProgress?.total ?? validCount, 'file')}</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 text-sm text-soft">
                    <DropHint onChoose={addFilesToQueue} />
                    <TargetChoice libraries={libraries} selected={selectedLib} nameOf={nameOf} onChange={setSelectedLib} />
                    <ul className="grid grid-cols-1 gap-1">
                        {queue.map(file => <StagedFileRow key={file.id} name={file.name} size={file.size} isDuplicate={Boolean(file.isDuplicate)} onRemove={() => removeFile(file.id)} />)}
                    </ul>
                    {problem && <SettingError>{problem}</SettingError>}
                </div>
            )}
        </Modal>
    );
};
