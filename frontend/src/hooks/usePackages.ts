import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { VarPackage, PackageAnalysis, ScanStageProgress, ScanStages, ScanEvent, ScanReason, ScanReport } from '../types';
import { IDLE_SLOTS, ScanSlots } from '../utils/slotLedger';
import { fetchWithAuth } from '../services/api';
import { EVENTS_MISSED, isHost, onHostEvent } from '../services/host';
import { fetchKnownPackages } from '../services/libraries';
import { waitForEventStream } from '../services/wails-polyfill';
import { isSamePath, normalizePath } from '../utils/normalizePath';

/** How long a browser waits for a further scan event once the server has answered that the scan is over. */
const LATE_EVENT_MS = 3000;

const wait = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

const EMPTY_STAGES: ScanStages = {
    discovery: { current: 0, total: 0, done: false },
    scanning:  { current: 0, total: 0, done: false },
    analyzing: { current: 0, total: 0, done: false },
};

/** Enabling or disabling a package renames its file, which must not look like one gone and one new. */
const scanIdentity = (filePath: string) => normalizePath(filePath).replace(/\.disabled$/, '');

// Signature of the fields that affect how a package renders, filters, and sorts.
// Comparing signatures lets the scan skip no-op updates so memoized cards and the
// sorted view don't churn when a rescan re-confirms data the grid already shows.
const pkgSignature = (p: VarPackage): string => [
    p.isEnabled, p.isCorrupt, p.hasThumbnail, p.thumbnailBase64 ? 1 : 0,
    p.isDuplicate, p.isExactDuplicate, p.isRemovable, p.missingDeps?.length || 0,
    p.obsoletedBy || '', (p.referencedBy || []).join(','),
    p.size, p.fileName, p.type || '', p.licenseType || '', p.creationDate, p.scanPhase,
    p.meta?.creator, p.meta?.packageName, p.meta?.version,
    (p.categories || []).join(','), (p.tags || []).join(','),
].join('|');

// applyScanned merges a Hard Pass result over an existing row. The Hard Pass
// carries file + metadata but NOT analysis (dep/dup/orphan run later), so its
// default flags must never overwrite flags already on the row — otherwise status
// badges flicker off and back on. Returns the existing reference unchanged when
// nothing render-relevant differs, so React.memo skips the card.
const applyScanned = (existing: VarPackage | undefined, incoming: VarPackage): VarPackage => {
    const base = existing ?? incoming;
    const merged: VarPackage = {
        ...base,
        filePath: incoming.filePath,
        fileName: incoming.fileName,
        size: incoming.size,
        meta: incoming.meta,
        type: incoming.type,
        categories: incoming.categories,
        tags: incoming.tags,
        licenseType: incoming.licenseType,
        creationDate: incoming.creationDate,
        thumbnailPath: incoming.thumbnailPath,
        hasThumbnail: incoming.hasThumbnail,
        thumbnailBase64: incoming.thumbnailBase64 || base.thumbnailBase64,
        isCorrupt: incoming.isCorrupt,
        isEnabled: incoming.filePath.endsWith('.var'),
        // Never downgrade a row the cache already analyzed back to 'scanned'.
        scanPhase: base.scanPhase === 'analyzed' ? 'analyzed' : 'scanned',
    };
    return existing && pkgSignature(existing) === pkgSignature(merged) ? existing : merged;
};

// applyAnalysis writes Link Pass results onto a row, reusing the existing
// reference when the flags already match (cache-first often already has them).
const applyAnalysis = (p: VarPackage, a: PackageAnalysis): VarPackage => {
    const merged: VarPackage = {
        ...p,
        missingDeps: a.missingDeps ?? [],
        isDuplicate: a.isDuplicate,
        isExactDuplicate: a.isExactDuplicate,
        isRemovable: a.isRemovable,
        obsoletedBy: a.obsoletedBy,
        referencedBy: a.referencedBy,
        scanPhase: 'analyzed',
    };
    return pkgSignature(p) === pkgSignature(merged) ? p : merged;
};

const collectTags = (packages: VarPackage[]) => [...new Set(packages.flatMap(pkg => pkg.tags ?? []))].sort();

/** Keeps the rows that did not change, so that their cards are not drawn again. */
const keepUnchanged = (shown: VarPackage[], current: VarPackage[]) => {
    const shownByPath = new Map(shown.map(pkg => [pkg.filePath, pkg]));
    return current.map(pkg => {
        const known = shownByPath.get(pkg.filePath);
        return known && pkgSignature(known) === pkgSignature(pkg) ? known : pkg;
    });
};

interface UsePackagesOptions {
    /** Without it only what the host already knows is shown. */
    canScan?: boolean;
}

export const usePackages = (activeLibraryPath: string, { canScan = true }: UsePackagesOptions = {}) => {
    const canScanRef = useRef(canScan);
    canScanRef.current = canScan;
    const [packages, setPackages] = useState<VarPackage[]>([]);
    /** The library `packages` belongs to; lags behind the active library until its scan starts. */
    const [loadedLibraryPath, setLoadedLibraryPath] = useState('');
    const [scanError, setScanError] = useState<string | null>(null);
    const [filteredPkgs, setFilteredPkgs] = useState<VarPackage[]>([]);
    const [availableTags, setAvailableTags] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const loadingRef = useRef(false);
    useEffect(() => { loadingRef.current = loading; }, [loading]);

    const [scanStages, setScanStages] = useState<ScanStages>(EMPTY_STAGES);
    const [scanReport, setScanReport] = useState<ScanReport | null>(null);
    const scanSessionId = useRef(0);
    const scanAbortController = useRef<AbortController | null>(null);
    const [isCancelling, setIsCancelling] = useState(false);

    // Sync tracker: normalised paths we've already added to avoid ghost duplicates.
    const knownPathsRef = useRef(new Set<string>());

    // Revalidate bookkeeping: paths the scan observed on disk, and whether the
    // grid was painted from cache (so scan:complete prunes now-deleted files).
    const seenThisScanRef = useRef(new Set<string>());
    const cacheSeededRef = useRef(false);

    const visiblePathsRef = useRef(new Set<string>());

    const [slotsState, setScanSlots] = useState<ScanSlots>(IDLE_SLOTS);
    const slotsEpochRef = useRef(0);
    const placeSlots = () => setScanSlots({ phase: 'placed', epoch: ++slotsEpochRef.current });
    const scanSlots = loading ? slotsState : IDLE_SLOTS;

    // ── Cancel ────────────────────────────────────────────────────────────────
    const cancelScan = useCallback(async (options: { resetLoading?: boolean } = {}) => {
        const { resetLoading = true } = options;
        if (!loadingRef.current) return;
        setIsCancelling(true);
        if (scanAbortController.current) scanAbortController.current.abort();
        if (window.go) {
            await window.go.main.App.CancelScan();
        } else {
            // Await the cancel so the modal stays visible and the new scan does not
            // start until the backend scan goroutine has actually stopped.
            // Flow: abort() closes the connection → Go cancels r.Context() → scan context
            // cancelled → runThreePhase returns → defer scanWg.Done() fires → Wait() unblocks.
            await fetchWithAuth('/api/scan/cancel').catch(() => { /* non-fatal */ });
        }
        if (resetLoading) {
            setLoading(false);
            setScanReport(previous => (previous?.state === 'running' ? { ...previous, state: 'stopped' } : previous));
        }
        setIsCancelling(false);
    }, []);

    // ── Priority bump ─────────────────────────────────────────────────────────
    /**
     * Tell the backend's Hard Pass to scan these paths next.
     * Called by FilterContext when the page changes, and by PackageCard on click.
     */
    const prioritizePackages = useCallback((paths: string[]) => {
        visiblePathsRef.current = new Set(paths.map(normalizePath));
        if (!window.go || paths.length === 0) return;
        window.go.main.App.SetCurrentPage(paths).catch(() => { /* non-fatal */ });
    }, []);

    const prioritizePackage = useCallback((path: string) => {
        if (!window.go) return;
        window.go.main.App.PrioritizePackage(path).catch(() => { /* non-fatal */ });
    }, []);

    // ── Scan ──────────────────────────────────────────────────────────────────
    const scanPackages = useCallback(async (reason: ScanReason = 'followup') => {
        if (!activeLibraryPath) {
            // Invalidates the events a scan of the library that just went away may still send.
            scanSessionId.current++;
            await cancelScan();
            setScanReport(null);
            setScanError(null);
            setPackages([]);
            setLoadedLibraryPath('');
            setFilteredPkgs([]);
            setAvailableTags([]);
            setScanStages(EMPTY_STAGES);
            return;
        }

        if (loadingRef.current) {
            await cancelScan({ resetLoading: false });
        }

        const currentId = ++scanSessionId.current;
        setScanSlots(IDLE_SLOTS);
        setLoading(true);
        setScanError(null);
        setScanStages(EMPTY_STAGES);
        const isScanning = canScanRef.current;
        setScanReport(isScanning ? { id: currentId, library: activeLibraryPath, reason, state: 'running', isFirst: true, total: 0, added: 0, removed: 0, corrupt: 0 } : null);
        const finishReport = (result: Partial<ScanReport>) =>
            setScanReport(previous => (previous?.id === currentId ? { ...previous, ...result } : previous));
        let hasEnded = false;
        let lastEventAt = 0;
        const failScan = (error: string) => {
            if (hasEnded) return;
            hasEnded = true;
            console.error('Library scan failed:', error);
            setScanError(error);
            finishReport({ state: 'failed', error });
            setLoading(false);
        };
        const wasCorruptById = new Map<string, boolean>();
        const seenIds = new Set<string>();
        const corruptIds = new Set<string>();
        const countChanges = (): Partial<ScanReport> => {
            const isFirst = wasCorruptById.size === 0;
            return {
                isFirst,
                total: seenIds.size,
                added: isFirst ? 0 : [...seenIds].filter(id => !wasCorruptById.has(id)).length,
                removed: seenIds.size === 0 ? 0 : [...wasCorruptById.keys()].filter(id => !seenIds.has(id)).length,
                corrupt: [...corruptIds].filter(id => !wasCorruptById.get(id)).length,
            };
        };
        /** A slow connection loses events, and another scan can end this one without any, so the server's answer also ends it. */
        const endWithoutEvents = async (response: Response) => {
            lastEventAt = Date.now();
            while (!hasEnded && Date.now() - lastEventAt < LATE_EVENT_MS) await wait(LATE_EVENT_MS - (Date.now() - lastEventAt));
            if (hasEnded || scanSessionId.current !== currentId || !loadingRef.current) return;
            const wasStopped = !(await response.text()).trim();
            const current = await fetchKnownPackages(activeLibraryPath);
            if (hasEnded || scanSessionId.current !== currentId) return;
            hasEnded = true;
            // Whatever still arrives is older than this list.
            scanSessionId.current++;
            setPackages(shown => keepUnchanged(shown, current));
            setAvailableTags(collectTags(current));
            if (!wasStopped) {
                seenIds.clear();
                corruptIds.clear();
                current.forEach(({ filePath, isCorrupt }) => {
                    seenIds.add(scanIdentity(filePath));
                    if (isCorrupt) corruptIds.add(scanIdentity(filePath));
                });
                const done = { current: current.length, total: current.length, done: true };
                setScanStages({ discovery: done, scanning: done, analyzing: done });
            }
            finishReport(wasStopped ? { state: 'stopped' } : { state: 'done', ...countChanges() });
            setLoading(false);
        };
        knownPathsRef.current.clear();
        seenThisScanRef.current.clear();
        cacheSeededRef.current = false;

        // ── Cache-first paint, then revalidate via the scan below ──────────────
        // Seeding knownPathsRef stops the Light Pass re-adding cached rows as
        // skeletons (avoids a full→skeleton→full flicker); the Hard Pass still
        // updates them in place, and deleted files are pruned on scan:complete.
        let known: VarPackage[] = [];
        let listError = '';
        try {
            known = await fetchKnownPackages(activeLibraryPath);
        } catch (error) {
            listError = error instanceof Error ? error.message : String(error);
        }
        // A newer scan superseded us during the await (e.g. a library switch, or
        // config validation nudging activeLibraryPath on launch). Abort so we
        // don't clear the grid, steal listeners, or cancel the winning scan.
        if (scanSessionId.current !== currentId) return;

        known.forEach(p => {
            knownPathsRef.current.add(normalizePath(p.filePath));
            wasCorruptById.set(scanIdentity(p.filePath), Boolean(p.isCorrupt));
        });
        setPackages(known);
        if (known.length > 0) {
            cacheSeededRef.current = true;
            placeSlots();
        }
        setLoadedLibraryPath(activeLibraryPath);
        setFilteredPkgs([]);

        if (!isScanning) {
            setAvailableTags(collectTags(known));
            if (listError) failScan(listError);
            else setLoading(false);
            return;
        }

        let isGridHeld = !cacheSeededRef.current && !!window.runtime;
        if (isGridHeld) setScanSlots({ phase: 'held', epoch: ++slotsEpochRef.current });

        if (window.runtime) {
            // Remove stale listeners
            window.runtime.EventsOff('package:discovered');
            window.runtime.EventsOff('package:scanned');
            window.runtime.EventsOff('scan:analysis:complete');
            window.runtime.EventsOff('scan:stage');
            window.runtime.EventsOff('scan:complete');
            window.runtime.EventsOff('scan:error');

            const currentScanPath = activeLibraryPath;

            /** Registers a scan listener that unwraps the envelope and drops events of other libraries. */
            const onLibraryEvent = <T,>(eventName: string, handler: (payload: T) => void) => {
                // @ts-ignore
                window.runtime.EventsOn(eventName, (event: ScanEvent<T>) => {
                    if (event?.libraryPath !== currentScanPath) return;
                    lastEventAt = Date.now();
                    handler(event.payload);
                });
            };

            // ── Buffered batch flush for discovered/scanned ───────────────────
            let discoveredBuffer: VarPackage[] = [];
            let scannedBuffer: VarPackage[] = [];
            let visibleScannedBuffer: VarPackage[] = [];
            let lastFlush = Date.now();
            let flushTimer: ReturnType<typeof setTimeout> | null = null;
            let frameHandle: number | null = null;

            const cancelFrameFlush = () => {
                if (frameHandle === null) return;
                cancelAnimationFrame(frameHandle);
                frameHandle = null;
            };

            // Visible-page results skip the 200 ms batch: one flush per frame, in
            // arrival order, so on-screen cards turn identified as results come in.
            const scheduleFrameFlush = () => {
                if (frameHandle !== null) return;
                frameHandle = requestAnimationFrame(() => {
                    frameHandle = null;
                    flushVisible();
                });
            };

            const scheduleFlush = (immediate = false) => {
                if (flushTimer) clearTimeout(flushTimer);
                const delay = immediate ? 0 : 200;
                flushTimer = setTimeout(() => {
                    flushTimer = null;
                    batchFlush();
                    lastFlush = Date.now();
                }, delay);
            };

            const libNorm = currentScanPath.replace(/\\/g, '/').toLowerCase();

            const applyBatch = (toDiscover: VarPackage[], toScan: VarPackage[]) => {
                if (toDiscover.length === 0 && toScan.length === 0) return;

                // Updaters run twice under StrictMode, so the ref is settled out here.
                const newRows: VarPackage[] = [];
                for (const p of toDiscover) {
                    const norm = normalizePath(p.filePath);
                    if (knownPathsRef.current.has(norm)) continue;
                    knownPathsRef.current.add(norm);
                    if (!norm.includes(libNorm)) continue;
                    newRows.push({ ...p, isEnabled: p.filePath.endsWith('.var'), scanPhase: 'discovered' });
                }

                setPackages(prev => {
                    const map = new Map<string, VarPackage>(prev.map(p => [p.filePath, p]));
                    let changed = false;

                    for (const row of newRows) {
                        map.set(row.filePath, row);
                        changed = true;
                    }

                    for (const p of toScan) {
                        const existing = map.get(p.filePath);
                        const merged = applyScanned(existing, p);
                        if (merged !== existing) {
                            map.set(p.filePath, merged);
                            changed = true;
                        }
                    }

                    // Returning prev unchanged makes React skip the re-render and the
                    // downstream sort — so re-confirming already-correct cache rows
                    // during a rescan never disturbs the grid being browsed.
                    return changed ? Array.from(map.values()) : prev;
                });
            };

            const batchFlush = () => {
                if (scanSessionId.current !== currentId) return;
                cancelFrameFlush();
                const toScan = [...scannedBuffer.splice(0), ...visibleScannedBuffer.splice(0)];
                applyBatch(discoveredBuffer.splice(0), toScan);
            };

            // Discovered rows always go first: a result must never land before its row.
            const flushVisible = () => {
                if (scanSessionId.current !== currentId) return;
                applyBatch(discoveredBuffer.splice(0), visibleScannedBuffer.splice(0));
            };

            const enumeratedPaths = new Set<string>();
            let enumerationTotal = 0;
            let isEnumerationDone = false;
            let hasPlacedEmptySnapshot = false;

            // Releases the held grid in the same batch as the final enumeration flush,
            // so the full ordered set appears at once. Arrival order is irrelevant:
            // slots come from sorting the whole set.
            const releaseGridWhenEnumerated = () => {
                const isTotalKnown = enumerationTotal > 0 || isEnumerationDone;
                if (isTotalKnown && enumeratedPaths.size >= enumerationTotal) releaseGrid();
            };

            const releaseGrid = () => {
                if (!isGridHeld) return;
                isGridHeld = false;
                hasPlacedEmptySnapshot = enumeratedPaths.size === 0;
                if (flushTimer) clearTimeout(flushTimer);
                flushTimer = null;
                batchFlush();
                placeSlots();
            };

            // A "finished, empty" enumeration followed by files can only be a stale
            // stage event; placing on it would turn the whole library into pending.
            const reholdIfPlacedEmpty = () => {
                if (!hasPlacedEmptySnapshot) return;
                hasPlacedEmptySnapshot = false;
                isGridHeld = true;
                isEnumerationDone = false;
                setScanSlots({ phase: 'held', epoch: ++slotsEpochRef.current });
            };

            // Phase 1 — Light Pass
            onLibraryEvent<VarPackage>('package:discovered', data => {
                if (scanSessionId.current !== currentId) return;
                seenThisScanRef.current.add(normalizePath(data.filePath));
                seenIds.add(scanIdentity(data.filePath));
                enumeratedPaths.add(normalizePath(data.filePath));
                discoveredBuffer.push(data);
                reholdIfPlacedEmpty();
                releaseGridWhenEnumerated();
                const now = Date.now();
                if (now - lastFlush > 200) scheduleFlush(true);
                else scheduleFlush();
            });

            // Phase 2 — Hard Pass
            onLibraryEvent<VarPackage>('package:scanned', data => {
                if (scanSessionId.current !== currentId) return;
                seenThisScanRef.current.add(normalizePath(data.filePath));
                seenIds.add(scanIdentity(data.filePath));
                if (data.isCorrupt) corruptIds.add(scanIdentity(data.filePath));
                if (visiblePathsRef.current.has(normalizePath(data.filePath))) {
                    visibleScannedBuffer.push(data);
                    scheduleFrameFlush();
                    return;
                }
                scannedBuffer.push(data);
                const now = Date.now();
                if (now - lastFlush > 200) scheduleFlush(true);
                else scheduleFlush();
            });

            // Phase 3 — Link Pass: ONE batch event with ALL analysis results.
            // The backend emits a single 'scan:analysis:complete' event after LinkPass().
            // We do ONE setPackages call using a Map for O(N) lookup — no O(N²).
            onLibraryEvent<PackageAnalysis[]>('scan:analysis:complete', analyses => {
                if (scanSessionId.current !== currentId) return;
                const byPath = new Map(analyses.map(a => [a.filePath, a]));
                setPackages(prev => {
                    let changed = false;
                    const next = prev.map(p => {
                        const a = byPath.get(p.filePath);
                        if (!a) return p;
                        const merged = applyAnalysis(p, a);
                        if (merged !== p) changed = true;
                        return merged;
                    });
                    return changed ? next : prev;
                });
            });

            // Stage progress
            onLibraryEvent<ScanStageProgress>('scan:stage', sp => {
                if (scanSessionId.current !== currentId) return;
                setScanStages(prev => ({
                    ...prev,
                    [sp.stage]: { current: sp.current, total: sp.total, done: sp.done },
                }));
                if (sp.stage === 'discovery') {
                    enumerationTotal = sp.total;
                    isEnumerationDone = sp.done;
                    releaseGridWhenEnumerated();
                } else if (!isHost() && sp.current > 0) {
                    // The stream keeps its order, so a file not seen by now was lost on the way.
                    releaseGrid();
                }
            });

            // Scan complete
            onLibraryEvent<boolean>('scan:complete', () => {
                if (scanSessionId.current !== currentId) return;
                hasEnded = true;
                if (flushTimer) clearTimeout(flushTimer);
                batchFlush();

                // Reconcile the cache-painted grid with disk: drop any entry the
                // scan never observed (its file was deleted since the last scan),
                // then build available tags from the final package list.
                setPackages(prev => {
                    // Only prune when the scan actually observed files; an empty
                    // seen-set means the scan was interrupted/cancelled, and pruning
                    // would wrongly wipe the cache-painted grid.
                    const reconciled = (cacheSeededRef.current && seenThisScanRef.current.size > 0)
                        ? prev.filter(p => seenThisScanRef.current.has(normalizePath(p.filePath)))
                        : prev;
                    setTimeout(() => setAvailableTags(collectTags(reconciled)), 0);
                    return reconciled;
                });
                finishReport({ state: 'done', ...countChanges() });
                setLoading(false);
            });

            onLibraryEvent<string>('scan:error', err => {
                if (scanSessionId.current !== currentId) return;
                if (err?.includes('canceled')) return;
                failScan(err);
            });
        }

        // Trigger scan on backend
        if (window.go) {
            try {
                await window.go.main.App.ScanPackages(activeLibraryPath);
            } catch (e: any) {
                failScan(e.message || String(e));
            }
        } else {
            // Web (server) mode — SSE/REST fallback.
            // MUST await: this keeps scanPackages() suspended while the scan is running,
            // matching the desktop behaviour (await ScanPackages()). This ensures that
            // when the library changes and a new scanPackages() call runs cancelScan(),
            // the previous invocation's event listeners have already been torn down and
            // the server scan has completed before the new one starts.
            if (scanAbortController.current) scanAbortController.current.abort();
            const controller = new AbortController();
            scanAbortController.current = controller;
            await waitForEventStream();
            if (controller.signal.aborted || scanSessionId.current !== currentId) return;
            try {
                const response = await fetchWithAuth(
                    `/api/packages?path=${encodeURIComponent(activeLibraryPath)}&_t=${Date.now()}`,
                    { signal: controller.signal }
                );
                if (!response.ok) {
                    const answer = await response.json().catch(() => null);
                    throw new Error(answer?.message || `HTTP ${response.status}`);
                }
                await endWithoutEvents(response);
            } catch (e: any) {
                // AbortError = we cancelled on purpose; don't clear loading here since
                // cancelScan() already handles state via resetLoading.
                if (e.name !== 'AbortError') {
                    failScan(e.message || String(e));
                }
            }
        }
    }, [activeLibraryPath, cancelScan]);

    /** Gets the list again without reading the folder. Resolves to whether it worked; a running scan brings it up to date anyway. */
    const reloadList = useCallback(async (): Promise<boolean> => {
        if (!activeLibraryPath || loadingRef.current) return true;
        const session = scanSessionId.current;
        try {
            const current = await fetchKnownPackages(activeLibraryPath);
            if (session === scanSessionId.current) {
                setPackages(shown => keepUnchanged(shown, current));
                setScanError(null);
            }
            return true;
        } catch (error) {
            console.error('Could not list the packages again:', error);
            return false;
        }
    }, [activeLibraryPath]);

    // A bulk action or another device changed files of the open library.
    useEffect(() => onHostEvent<ScanEvent<unknown>>('library:changed', event => {
        if (isSamePath(event?.libraryPath ?? '', activeLibraryPath)) void reloadList();
    }), [activeLibraryPath, reloadList]);
    useEffect(() => onHostEvent(EVENTS_MISSED, () => { void reloadList(); }), [reloadList]);

    // Cleanup listeners on unmount
    useEffect(() => {
        return () => {
            if (scanAbortController.current) scanAbortController.current.abort();
            if (window.runtime) {
                window.runtime.EventsOff('package:discovered');
                window.runtime.EventsOff('package:scanned');
                window.runtime.EventsOff('scan:analysis:complete');
                window.runtime.EventsOff('scan:stage');
                window.runtime.EventsOff('scan:complete');
                window.runtime.EventsOff('scan:error');
            }
        };
    }, []);

    // Creator / type status badges for sidebar (unchanged logic, minus the frontend analyzePackages)
    const { creatorStatus, typeStatus } = useMemo(() => {
        const cStatus: Record<string, 'normal' | 'warning' | 'error'> = {};
        const tStatus: Record<string, 'normal' | 'warning' | 'error'> = {};
        const update = (map: Record<string, 'normal' | 'warning' | 'error'>, key: string, val: 'normal' | 'warning' | 'error') => {
            if (val === 'error') map[key] = 'error';
            else if (val === 'warning' && map[key] !== 'error') map[key] = 'warning';
            else if (!map[key]) map[key] = 'normal';
        };

        packages.forEach(p => {
            let status: 'normal' | 'warning' | 'error' = 'normal';
            if (p.isEnabled) {
                if (p.missingDeps?.length) status = 'error';
                else if (p.isDuplicate) status = 'warning';
            }
            update(cStatus, p.meta?.creator || 'Unknown', status);
            (p.categories?.length ? p.categories : ['Other']).forEach(c => update(tStatus, c, status));
        });

        return { creatorStatus: cStatus, typeStatus: tStatus };
    }, [packages]);

    return {
        packages,
        loadedLibraryPath,
        setPackages,
        scanError,
        scanSlots,
        filteredPkgs,
        setFilteredPkgs,
        availableTags,
        setAvailableTags,
        loading,
        setLoading,
        scanStages,
        setScanStages,
        scanReport,
        scanPackages,
        reloadList,
        cancelScan,
        prioritizePackages,
        prioritizePackage,
        creatorStatus,
        typeStatus,
        isCancelling,
    };
};
