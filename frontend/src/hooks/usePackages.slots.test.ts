import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePackages } from './usePackages';
import { useFilters } from './useFilters';
import { VarPackage } from '../types';

const LIBRARY = 'C:/lib';
const EVENT_BATCH_MS = 200;

type Handler = (payload?: unknown) => void;

const handlers = new Map<string, Handler>();
let cachedRows: VarPackage[] = [];

const buildPackage = (name: string, overrides: Partial<VarPackage> = {}): VarPackage => ({
    filePath: `${LIBRARY}/AddonPackages/${name}.1.var`,
    fileName: `${name}.1.var`,
    isEnabled: true,
    isCorrupt: false,
    size: 1,
    creationDate: '2024-01-01T00:00:00Z',
    meta: { creator: 'Creator', packageName: name, version: '1' },
    categories: [],
    tags: [],
    ...overrides,
} as VarPackage);

const useGrid = () => {
    const packageLogic = usePackages(LIBRARY);
    const filters = useFilters(packageLogic.packages, packageLogic.scanSlots);
    return { packageLogic, filters };
};

const emitForLibrary = (libraryPath: string, event: string, payload?: unknown) =>
    act(() => { handlers.get(event)?.({ libraryPath, payload }); });
const emit = (event: string, payload?: unknown) => emitForLibrary(LIBRARY, event, payload);
const advanceBatch = () => act(() => { vi.advanceTimersByTime(EVENT_BATCH_MS + 1); });
const discoveryStage = (current: number, total: number, done = false) =>
    emit('scan:stage', { stage: 'discovery', current, total, done });

const startScan = async (result: { current: ReturnType<typeof useGrid> }) => {
    await act(async () => { void result.current.packageLogic.scanPackages(); });
    await act(async () => { await Promise.resolve(); });
};

const names = (result: { current: ReturnType<typeof useGrid> }) =>
    result.current.filters.filteredPkgs.map(p => p.meta.packageName);

beforeEach(() => {
    vi.useFakeTimers();
    handlers.clear();
    cachedRows = [];
    localStorage.setItem('sortMode', 'name-asc');
    const runtime = window.runtime as unknown as Record<string, unknown>;
    runtime.EventsOn = (event: string, handler: Handler) => { handlers.set(event, handler); };
    runtime.EventsOff = (event: string) => { handlers.delete(event); };
    (window as unknown as { go: unknown }).go = {
        main: {
            App: {
                GetCachedPackages: vi.fn(async () => cachedRows),
                ScanPackages: vi.fn(() => new Promise(() => undefined)),
                CancelScan: vi.fn(async () => undefined),
                SetCurrentPage: vi.fn(async () => undefined),
            },
        },
    };
});

afterEach(() => {
    vi.useRealTimers();
    delete (window as unknown as { go?: unknown }).go;
});

describe('library scoping', () => {
    it('ignores scan events that belong to a different library', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        emitForLibrary('C:/other', 'scan:stage', { stage: 'discovery', current: 0, total: 1, done: false });
        emitForLibrary('C:/other', 'package:discovered', buildPackage('Foreign'));
        emitForLibrary('C:/other', 'scan:complete', true);
        advanceBatch();

        expect(result.current.packageLogic.packages).toEqual([]);
        expect(result.current.packageLogic.loading).toBe(true);

        emit('package:discovered', buildPackage('Alpha'));
        advanceBatch();
        expect(result.current.packageLogic.packages.map(p => p.meta.packageName)).toEqual(['Alpha']);
    });
});

describe('a package read for the first time', () => {
    it('takes over its license, so that price and license filters know it', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        discoveryStage(0, 1);
        emit('package:discovered', buildPackage('Alpha'));
        advanceBatch();
        emit('package:scanned', buildPackage('Alpha', { licenseType: 'PC' }));
        advanceBatch();
        expect(result.current.packageLogic.packages[0].licenseType).toBe('PC');
    });
});

describe('scan report', () => {
    const reportOf = (result: { current: ReturnType<typeof useGrid> }) => result.current.packageLogic.scanReport;
    const scanAll = async (result: { current: ReturnType<typeof useGrid> }, found: VarPackage[]) => {
        await startScan(result);
        discoveryStage(0, found.length);
        found.forEach(pkg => emit('package:discovered', pkg));
        found.forEach(pkg => emit('package:scanned', pkg));
        advanceBatch();
        emit('scan:complete', true);
        advanceBatch();
    };

    it('counts what is new, gone and newly corrupt compared with the last scan', async () => {
        cachedRows = [buildPackage('Kept'), buildPackage('Gone'), buildPackage('Known', { isCorrupt: true })];
        const { result } = renderHook(useGrid);
        await scanAll(result, [buildPackage('Kept'), buildPackage('Known', { isCorrupt: true }), buildPackage('New'), buildPackage('Broken', { isCorrupt: true })]);

        expect(reportOf(result)).toMatchObject({ state: 'done', isFirst: false, total: 4, added: 2, removed: 1, corrupt: 1 });
    });

    it('does not take a disabled package for one gone and one new', async () => {
        cachedRows = [buildPackage('Alpha')];
        const { result } = renderHook(useGrid);
        await scanAll(result, [buildPackage('Alpha', { filePath: `${LIBRARY}/AddonPackages/Alpha.1.var.disabled`, isEnabled: false })]);

        expect(reportOf(result)).toMatchObject({ added: 0, removed: 0 });
    });

    it('calls nothing new on the first scan of a library', async () => {
        const { result } = renderHook(useGrid);
        await scanAll(result, [buildPackage('Alpha')]);

        expect(reportOf(result)).toMatchObject({ state: 'done', isFirst: true, total: 1, added: 0 });
    });

    it('tells a stopped scan and a failed one apart', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        await act(async () => { await result.current.packageLogic.cancelScan(); });
        expect(reportOf(result)?.state).toBe('stopped');

        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        await startScan(result);
        emit('scan:error', 'Access is denied.');
        expect(reportOf(result)).toMatchObject({ state: 'failed', error: 'Access is denied.' });
    });
});

describe('library removal', () => {
    it('stops the scan and empties the grid when the active library goes away, ignoring its late events', async () => {
        const { result, rerender } = renderHook(
            ({ path }: { path: string }) => {
                const packageLogic = usePackages(path);
                const filters = useFilters(packageLogic.packages, packageLogic.scanSlots);
                return { packageLogic, filters };
            },
            { initialProps: { path: LIBRARY } },
        );
        await act(async () => { void result.current.packageLogic.scanPackages(); });
        await act(async () => { await Promise.resolve(); });
        discoveryStage(0, 2);
        emit('package:discovered', buildPackage('Alpha'));
        emit('package:discovered', buildPackage('Bravo'));
        advanceBatch();
        expect(result.current.filters.filteredPkgs).toHaveLength(2);
        expect(result.current.packageLogic.loading).toBe(true);

        rerender({ path: '' });
        await act(async () => { await result.current.packageLogic.scanPackages(); });
        emit('package:discovered', buildPackage('Late'));
        advanceBatch();

        const app = (window as unknown as { go: { main: { App: { CancelScan: ReturnType<typeof vi.fn> } } } }).go.main.App;
        expect(app.CancelScan).toHaveBeenCalled();
        expect(result.current.packageLogic.loading).toBe(false);
        expect(result.current.packageLogic.packages).toEqual([]);
        expect(result.current.filters.filteredPkgs).toEqual([]);
    });
});

describe('cold scan', () => {
    it('shows no partial grid until enumeration is complete, then the full ordered set at once', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);

        discoveryStage(0, 4);
        emit('package:discovered', buildPackage('Delta'));
        emit('package:discovered', buildPackage('Alpha'));
        advanceBatch();
        emit('package:discovered', buildPackage('Charlie'));
        advanceBatch();
        expect(result.current.packageLogic.scanSlots.phase).toBe('held');
        expect(names(result)).toEqual([]);

        emit('package:discovered', buildPackage('Bravo'));

        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');
        expect(names(result)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
        expect(result.current.filters.filteredPkgs.every(p => p.scanPhase === 'discovered')).toBe(true);
    });

    it('places the same slots whatever order the events arrive in', async () => {
        const arrivals = [
            ['Delta', 'Alpha', 'Charlie', 'Bravo'],
            ['Bravo', 'Charlie', 'Delta', 'Alpha'],
            ['Alpha', 'Bravo', 'Charlie', 'Delta'],
        ];
        for (const arrival of arrivals) {
            const { result, unmount } = renderHook(useGrid);
            await startScan(result);
            discoveryStage(0, arrival.length);
            arrival.forEach(name => emit('package:discovered', buildPackage(name)));
            advanceBatch();
            expect(names(result)).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
            unmount();
        }
    });

    it('releases an empty library once the enumeration stage reports done', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);

        discoveryStage(0, 0, true);

        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');
    });

    it('does not move any placed card when identification and analysis events arrive shuffled', async () => {
        localStorage.setItem('sortMode', 'size-asc');
        const { result } = renderHook(useGrid);
        await startScan(result);
        const discovered = [
            buildPackage('Alpha', { size: 10 }),
            buildPackage('Bravo', { size: 20 }),
            buildPackage('Charlie', { size: 30 }),
        ];
        discoveryStage(0, 3);
        [...discovered].reverse().forEach(p => emit('package:discovered', p));
        const placedOrder = names(result);
        expect(placedOrder).toEqual(['Alpha', 'Bravo', 'Charlie']);

        const reversedSizes = [
            { ...discovered[2], size: 1, categories: ['Clothing'] },
            { ...discovered[0], size: 999, categories: ['Hair'] },
            { ...discovered[1], size: 500, categories: ['Looks'] },
        ];
        reversedSizes.forEach(p => {
            emit('package:scanned', p);
            expect(names(result)).toEqual(placedOrder);
        });
        advanceBatch();
        expect(names(result)).toEqual(placedOrder);

        emit('scan:analysis:complete', discovered.map(p => ({
            filePath: p.filePath, missingDeps: ['X.Y.1'], isDuplicate: true, isExactDuplicate: false, isRemovable: false,
        })));
        expect(names(result)).toEqual(placedOrder);
    });

    it('leaves a consistent, sorted grid when the scan is cancelled while held', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        discoveryStage(0, 3);
        emit('package:discovered', buildPackage('Charlie'));
        emit('package:discovered', buildPackage('Alpha'));
        advanceBatch();
        expect(names(result)).toEqual([]);

        await act(async () => { await result.current.packageLogic.cancelScan(); });
        advanceBatch();

        expect(result.current.packageLogic.scanSlots.phase).toBe('idle');
        expect(names(result)).toEqual(['Alpha', 'Charlie']);
    });
});

describe('visible page results', () => {
    const FRAME_MS = 16;
    const advanceFrame = () => act(() => { vi.advanceTimersByTime(FRAME_MS); });
    const phaseOf = (result: { current: ReturnType<typeof useGrid> }, name: string) =>
        result.current.filters.filteredPkgs.find(p => p.meta.packageName === name)?.scanPhase;

    const startVisibleScan = async (visibleNames: string[]) => {
        const hook = renderHook(useGrid);
        await startScan(hook.result);
        const all = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
        discoveryStage(0, all.length);
        all.forEach(name => emit('package:discovered', buildPackage(name)));
        act(() => hook.result.current.packageLogic.prioritizePackages(
            visibleNames.map(name => buildPackage(name).filePath),
        ));
        return hook.result;
    };

    it('applies visible results on the next frame, in arrival order, without waiting for the batch', async () => {
        const result = await startVisibleScan(['Alpha', 'Bravo', 'Charlie']);

        emit('package:scanned', buildPackage('Charlie'));
        expect(phaseOf(result, 'Charlie')).toBe('discovered');
        advanceFrame();
        expect(phaseOf(result, 'Charlie')).toBe('scanned');
        expect(phaseOf(result, 'Alpha')).toBe('discovered');

        emit('package:scanned', buildPackage('Alpha'));
        advanceFrame();
        expect(phaseOf(result, 'Alpha')).toBe('scanned');
        expect(phaseOf(result, 'Bravo')).toBe('discovered');
    });

    it('applies every visible result that arrives within one frame together', async () => {
        const result = await startVisibleScan(['Alpha', 'Bravo', 'Charlie']);

        emit('package:scanned', buildPackage('Alpha'));
        emit('package:scanned', buildPackage('Bravo'));
        expect(['Alpha', 'Bravo'].map(name => phaseOf(result, name))).toEqual(['discovered', 'discovered']);
        advanceFrame();

        expect(['Alpha', 'Bravo'].map(name => phaseOf(result, name))).toEqual(['scanned', 'scanned']);
    });

    it('keeps off-screen results on the batch timer', async () => {
        const result = await startVisibleScan(['Alpha']);
        emit('package:scanned', buildPackage('Charlie'));
        advanceBatch();
        expect(phaseOf(result, 'Charlie')).toBe('scanned');

        emit('package:scanned', buildPackage('Delta'));
        advanceFrame();
        expect(phaseOf(result, 'Delta')).toBe('discovered');

        advanceBatch();
        expect(phaseOf(result, 'Delta')).toBe('scanned');
    });

    it('never moves a card when visible results land', async () => {
        const result = await startVisibleScan(['Alpha', 'Bravo']);
        const before = names(result);

        emit('package:scanned', buildPackage('Bravo', { size: 9999 }));
        advanceFrame();

        expect(names(result)).toEqual(before);
    });
});

describe('cold scan hold window', () => {
    it('stays held while the enumeration total is unknown, however many files arrive', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);

        discoveryStage(0, 0);
        ['Alpha', 'Bravo', 'Charlie'].forEach(name => emit('package:discovered', buildPackage(name)));

        expect(result.current.packageLogic.scanSlots.phase).toBe('held');
    });

    it('ends in the same event that completes the list, with no timer involved', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        discoveryStage(0, 2);

        emit('package:discovered', buildPackage('Bravo'));
        expect(result.current.packageLogic.scanSlots.phase).toBe('held');

        emit('package:discovered', buildPackage('Alpha'));
        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');
        expect(names(result)).toEqual(['Alpha', 'Bravo']);
    });

    it('ends when the total arrives after every file was already enumerated', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        emit('package:discovered', buildPackage('Bravo'));
        emit('package:discovered', buildPackage('Alpha'));
        expect(result.current.packageLogic.scanSlots.phase).toBe('held');

        discoveryStage(2, 2);

        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');
        expect(names(result)).toEqual(['Alpha', 'Bravo']);
    });
});

describe('re-adding an indexed library with no cached rows', () => {
    const LIBRARY_SIZE = 600;
    const DISCOVERY_CHUNK = 50;
    const allNames = Array.from({ length: LIBRARY_SIZE }, (_, index) => `Pkg${String(index).padStart(4, '0')}`);
    const stageProgress = (stage: string, current: number, total: number, done = false) =>
        emit('scan:stage', { stage, current, total, done });

    const streamDiscovery = (result: { current: ReturnType<typeof useGrid> }, upTo = LIBRARY_SIZE) => {
        stageProgress('discovery', 0, LIBRARY_SIZE);
        for (let index = 0; index < upTo; index++) {
            emit('package:discovered', buildPackage(allNames[index]));
            if ((index + 1) % DISCOVERY_CHUNK === 0) {
                stageProgress('discovery', index + 1, LIBRARY_SIZE);
                advanceBatch();
                expect(result.current.filters.pendingCount).toBe(0);
            }
        }
    };

    it('holds, never counts the cold discoveries as pending, and places every slot at once', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);

        streamDiscovery(result, LIBRARY_SIZE - 1);
        expect(names(result)).toEqual([]);
        emit('package:discovered', buildPackage(allNames[LIBRARY_SIZE - 1]));
        stageProgress('discovery', LIBRARY_SIZE, LIBRARY_SIZE, true);

        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');
        expect(names(result)).toEqual(allNames);
        expect(result.current.filters.pendingCount).toBe(0);
        stageProgress('analyzing', 10, LIBRARY_SIZE);
        advanceBatch();
        expect(names(result)).toEqual(allNames);
        expect(result.current.filters.pendingCount).toBe(0);
    });

    it('is not released by a finished discovery event left over from the previous scan', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);

        stageProgress('discovery', 0, 0, true);
        streamDiscovery(result, LIBRARY_SIZE - 1);
        expect(result.current.packageLogic.scanSlots.phase).toBe('held');
        expect(result.current.filters.pendingCount).toBe(0);
    });

    it('is not released by a smaller total left over from the previous scan', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);

        stageProgress('discovery', 20, 20, true);
        stageProgress('discovery', 0, LIBRARY_SIZE);
        streamDiscovery(result, LIBRARY_SIZE - 1);
        expect(names(result)).toEqual([]);
        expect(result.current.filters.pendingCount).toBe(0);
    });

    it('starts cold even while the previous library is still in state', async () => {
        cachedRows = [buildPackage('Old1'), buildPackage('Old2')];
        const { result } = renderHook(useGrid);
        await startScan(result);
        expect(names(result)).toEqual(['Old1', 'Old2']);

        cachedRows = [];
        await startScan(result);
        expect(result.current.packageLogic.scanSlots.phase).toBe('held');
        expect(names(result)).toEqual([]);

        streamDiscovery(result);
        expect(names(result)).toEqual(allNames);
        expect(result.current.filters.pendingCount).toBe(0);
    });

    it('treats a placed ledger with an empty snapshot as cold, never as everything pending', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        stageProgress('discovery', 0, 0, true);
        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');

        ['Charlie', 'Alpha', 'Bravo'].forEach(name => emit('package:discovered', buildPackage(name)));
        advanceBatch();

        expect(result.current.filters.pendingCount).toBe(0);
    });

    it('still counts a file added after a placed snapshot as pending', async () => {
        cachedRows = [buildPackage('Alpha')];
        const { result } = renderHook(useGrid);
        await startScan(result);
        emit('package:discovered', buildPackage('Zulu'));
        advanceBatch();
        expect(result.current.filters.pendingCount).toBe(1);
    });

    it('leaves a sorted grid after completion and after a cancel', async () => {
        const { result } = renderHook(useGrid);
        await startScan(result);
        streamDiscovery(result, 100);
        await act(async () => { await result.current.packageLogic.cancelScan(); });
        advanceBatch();
        expect(names(result)).toEqual(allNames.slice(0, 100));

        await startScan(result);
        streamDiscovery(result);
        emit('scan:complete');
        expect(names(result)).toEqual(allNames);
        expect(result.current.filters.pendingCount).toBe(0);
    });
});

describe('cold scan under React.StrictMode', () => {
    const strictWrapper = ({ children }: { children: React.ReactNode }) =>
        React.createElement(React.StrictMode, null, children);

    it('places every discovered package even though state updaters run twice', async () => {
        const { result } = renderHook(useGrid, { wrapper: strictWrapper });
        await startScan(result);

        discoveryStage(0, 3);
        ['Charlie', 'Alpha', 'Bravo'].forEach(name => emit('package:discovered', buildPackage(name)));
        advanceBatch();

        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');
        expect(names(result)).toEqual(['Alpha', 'Bravo', 'Charlie']);
        expect(result.current.filters.pendingCount).toBe(0);
    });
});

describe('cache-painted library', () => {
    it('renders final immediately and is not held', async () => {
        cachedRows = [buildPackage('Bravo'), buildPackage('Alpha')];
        const { result } = renderHook(useGrid);
        await startScan(result);

        expect(result.current.packageLogic.scanSlots.phase).toBe('placed');
        expect(names(result)).toEqual(['Alpha', 'Bravo']);
        expect(result.current.filters.filteredPkgs.every(p => p.scanPhase === 'analyzed')).toBe(true);
    });

    it('keeps a newly discovered file out of the grid until the scan completes', async () => {
        cachedRows = [buildPackage('Bravo'), buildPackage('Delta')];
        const { result } = renderHook(useGrid);
        await startScan(result);

        discoveryStage(0, 3);
        emit('package:discovered', buildPackage('Charlie'));
        emit('package:discovered', buildPackage('Bravo'));
        emit('package:discovered', buildPackage('Delta'));
        advanceBatch();

        expect(names(result)).toEqual(['Bravo', 'Delta']);
        expect(result.current.filters.pendingCount).toBe(1);

        emit('scan:complete');

        expect(names(result)).toEqual(['Bravo', 'Charlie', 'Delta']);
        expect(result.current.filters.pendingCount).toBe(0);
    });

    it('applies deletions live and drops the file at completion', async () => {
        cachedRows = [buildPackage('Alpha'), buildPackage('Bravo')];
        const { result } = renderHook(useGrid);
        await startScan(result);

        emit('package:discovered', buildPackage('Alpha'));
        emit('scan:complete');

        expect(names(result)).toEqual(['Alpha']);
    });
});

describe('content-dependent filters during a scan', () => {
    const typeQuery = 'type:clothing';

    it('does not add, drop or reshuffle visible cards until the scan completes', async () => {
        cachedRows = [
            buildPackage('Alpha', { categories: ['Clothing'] }),
            buildPackage('Bravo', { categories: ['Hair'] }),
            buildPackage('Charlie', { categories: ['Clothing'] }),
        ];
        const { result } = renderHook(useGrid);
        await startScan(result);
        act(() => result.current.filters.setSearchQuery(typeQuery));
        const visibleBefore = names(result);
        expect(visibleBefore).toEqual(['Alpha', 'Charlie']);

        discoveryStage(0, 4);
        cachedRows.forEach(p => emit('package:discovered', p));
        emit('package:discovered', buildPackage('Delta'));
        emit('package:scanned', buildPackage('Alpha', { categories: ['Hair'] }));
        emit('package:scanned', buildPackage('Bravo', { categories: ['Clothing'] }));
        emit('package:scanned', buildPackage('Delta', { categories: ['Clothing'] }));
        advanceBatch();

        expect(names(result)).toEqual(visibleBefore);
        expect(result.current.filters.pendingCount).toBe(2);

        emit('scan:complete');

        expect(names(result)).toEqual(['Bravo', 'Charlie', 'Delta']);
        expect(result.current.filters.pendingCount).toBe(0);
    });
});
