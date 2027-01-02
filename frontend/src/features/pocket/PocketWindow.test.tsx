import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ActionPlan, ActionRequest, PlanCopy, PlanRow } from '../../services/actions';
import { Job } from '../../services/jobs';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';
import { VarPackage } from '../../types';
import { PocketProvider, usePocket } from './PocketContext';
import { PocketWindow } from './PocketWindow';

const MAIN = 'C:/main', OTHER = 'D:/other';
const toasts = { showToast: vi.fn(), removeToast: vi.fn(), addToast: vi.fn() };
const selection = { isSelecting: true, clearSelection: vi.fn() };
const jobsContext = { jobs: [] as Job[], showInWindow: vi.fn(), stopJob: vi.fn(), continueJob: vi.fn() };
const library = { libraries: [MAIN, OTHER], activeLibraryPath: MAIN, isMixed: false, nameOf: (path: string) => path.split('/').pop(), libraryOf: (path: string) => (path.startsWith(OTHER) ? OTHER : MAIN) };
const access = { canEdit: () => true, isPaused: () => false, canDownload: () => true, isLocked: () => false };
vi.mock('../../context/ToastContext', () => ({ useToasts: () => toasts }));
vi.mock('../../context/SelectionContext', () => ({ useSelectionContext: () => selection }));
vi.mock('../../context/JobsContext', () => ({ useJobs: () => jobsContext }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => library }));
vi.mock('../../context/ScreenContext', () => ({ useScreenContext: () => ({ setScreen: vi.fn() }) }));
vi.mock('../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => access }));
vi.mock('../library/components/PackageThumbnail', () => ({ PackageThumbnail: () => null }));

/** A backend with three packages, in which "Dress" needs "Cloth" and "Shop" needs "Cloth" too. */
const files: Record<string, { name: string; needs: string[]; usedBy: string[] }> = {
    [`${MAIN}/Dress.var`]: { name: 'Dress', needs: [`${MAIN}/Cloth.var`], usedBy: [] },
    [`${MAIN}/Cloth.var`]: { name: 'Cloth', needs: [], usedBy: ['Shop', 'Dress'] },
    [`${MAIN}/Shoes.var`]: { name: 'Shoes', needs: [], usedBy: [] },
};
const plan = vi.fn(async (request: ActionRequest): Promise<ActionPlan> => {
    const picked = request.paths.filter(path => files[path]);
    const dependencies = request.mode === 'look' || !request.includeDependencies ? [] : [...new Set(picked.flatMap(path => files[path].needs))].filter(path => !picked.includes(path));
    const going = [...picked, ...dependencies].map(path => files[path].name);
    const rows = [...picked, ...dependencies].map((path): PlanRow => {
        const { name, needs, usedBy } = files[path];
        const users = request.mode === 'delete' ? usedBy.filter(user => !going.includes(user)).map(user => ({ filePath: `${MAIN}/${user}.var`, creator: 'Maker', packageName: user, version: '1' })) : [];
        const make = (key: string, target: string): PlanCopy => {
            const isHeld = users.length > 0 && !request.includeUsed;
            const isSkipped = request.overrides[key] === false;
            return { key, library: target, folder: '', filePath: path, size: 1024, state: request.mode === 'look' ? 'available' : isSkipped || (isHeld && !request.overrides[key]) ? 'skip' : 'run', reason: isSkipped ? 'skipped' : isHeld ? 'used' : '', users, userCount: users.length, hasTwin: false };
        };
        return {
            key: name, parent: picked.includes(path) ? '' : files[picked[0]].name, missing: 0, needs: request.mode === 'look' ? [] : needs.map(need => files[need].name),
            package: { filePath: path, library: MAIN, fileName: `${name}.var`, creator: 'Maker', packageName: name, version: '1', type: 'Look', licenseType: 'CC BY', size: 1024, isEnabled: true, isCorrupt: false },
            copies: request.mode === 'install' ? request.targets.map(target => make(`${target}|${name}`, target)) : request.mode === 'look' || request.targets.includes(MAIN) ? [make(path, MAIN)] : [],
        };
    });
    return {
        mode: request.mode, rows, presence: { [MAIN]: picked.length, [OTHER]: 0 }, unscanned: [], limits: [], fitting: [],
        ...(request.mode === 'delete' && { removal: { lastCopies: rows.filter(({ copies }) => copies.some(({ state }) => state === 'run')).map(({ key }) => key), paid: [], again: [], broken: [], brokenCount: 0, keptForOthers: 1, untouched: [], keptTwins: [] } }),
    };
});
const app = { PlanAction: plan, StartAction: vi.fn(), SaveAsZip: vi.fn() };

const packageOf = (name: string) => ({ filePath: `${MAIN}/${name}.var`, fileName: `${name}.var` }) as VarPackage;
let pocket: ReturnType<typeof usePocket>;
const Probe = () => { pocket = usePocket(); return null; };
const tree = () => <PocketProvider><Probe /><PocketWindow privacy={{ censorThumbnails: false, blurAmount: 0, hidePackageNames: false, hideCreatorNames: false }} /></PocketProvider>;
const start = () => render(tree());
const tile = (name: string) => screen.findByRole('checkbox', { name });
const isTicked = async (name: string) => (await tile(name)).getAttribute('aria-checked') === 'true';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const settle = () => act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
const job = (extra: Partial<Job>): Job => ({ id: 'job', kind: 'delete', subject: '', state: 'running', isStopped: false, total: 1, finished: 0, failures: [], current: '', bytes: 0, bytesDone: 0, startedAt: 1, ...extra });

describe('PocketWindow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        stubMemoryLocalStorage();
        vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
        jobsContext.jobs = [];
        (window as any).go = { main: { App: app } };
        app.StartAction.mockResolvedValue('job');
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
        delete (window as any).go;
    });

    it('asks what to do, and already says what each action would do', async () => {
        start();
        act(() => pocket.addToPocket([packageOf('Dress'), packageOf('Shoes')]));
        act(() => pocket.openPocket());
        expect(await screen.findByRole('heading', { name: '2 packages in your pocket' })).toBeTruthy();
        expect(screen.getByRole('radio', { name: /Disable/ }).textContent).toContain('Turns off all 2');
        expect((screen.getByRole('radio', { name: /Enable/ }) as HTMLButtonElement).disabled).toBe(true);
        expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
    });

    it('deletes only after a second question, and confirms exactly the files it showed', async () => {
        start();
        act(() => pocket.act('delete', [packageOf('Dress')]));
        fireEvent.click(await screen.findByRole('button', { name: 'Delete 1 package…' }));
        expect(app.StartAction).not.toHaveBeenCalled();
        expect(screen.getByText('You will have no copy left')).toBeTruthy();
        fireEvent.click(button('Move 1 file to the Recycle Bin'));
        await settle();
        expect(app.StartAction.mock.calls[0][0]).toMatchObject({ mode: 'delete', paths: [`${MAIN}/Dress.var`], targets: [MAIN], includeUsed: false });
        expect(app.StartAction.mock.calls[0][1]).toEqual([`${MAIN}/Dress.var`]);
        expect(jobsContext.showInWindow).toHaveBeenCalledWith('job');
    });

    it.each([
        ['warns in red before the last copy of something taken down goes', { staysIn: [], isNewerThere: false }, 'Your last copy of a package that was taken down', false],
        ['says where a copy of something taken down stays', { staysIn: [OTHER], isNewerThere: true }, 'This was taken down, but you keep a copy', true],
    ])('%s', async (_, where, title, isOnlyNoted) => {
        const answer = plan.getMockImplementation()!;
        plan.mockImplementation(async request => {
            const result = await answer(request);
            if (result.removal) Object.assign(result.removal, { takenDown: [{ key: result.rows[0].key, source: 'VaM Hub', lastSeen: 0, older: '', ...where }] });
            return result;
        });
        start();
        act(() => pocket.act('delete', [packageOf('Dress')]));
        fireEvent.click(await screen.findByRole('button', { name: 'Delete 1 package…' }));
        expect(screen.getByText(title)).toBeTruthy();
        expect(screen.queryAllByText(/A newer version stays in other\./)).toHaveLength(isOnlyNoted ? 1 : 0);
        expect(screen.queryAllByText('You will have no copy left')).toHaveLength(isOnlyNoted ? 1 : 0);
        plan.mockImplementation(answer);
    });

    it('does not delete a dependency that another package uses, unless asked to', async () => {
        start();
        act(() => pocket.act('delete', [packageOf('Dress')], { includesDependencies: true }));
        expect(await isTicked('Dress')).toBe(true);
        expect(await isTicked('Cloth')).toBe(false);
        expect(screen.getByText('Used by 1')).toBeTruthy();

        fireEvent.click(screen.getByRole('switch', { name: 'Even if other packages depend on them' }));
        await waitFor(async () => expect(await isTicked('Cloth')).toBe(true));
        expect(button('Delete 2 packages…')).toBeTruthy();
    });

    describe('with own files of the user', () => {
        const EVENING = { files: [{ name: 'Evening', kind: 'scene' as const, folder: 'Saves/scene', game: 'Game', isLoose: false, path: '' }], count: 1 };
        const change = (edit: (plan: ActionPlan) => void) => plan.mockImplementation(async request => {
            const answer = await original(request);
            edit(answer);
            return answer;
        });
        const original = plan.getMockImplementation()!;
        afterEach(() => { plan.mockImplementation(original); });

        it('warns before deleting what they use, and does not stand in the way', async () => {
            change(answer => {
                answer.ownFiles = 'done';
                if (answer.mode !== 'delete') return;
                answer.rows[0].copies[0].ownUse = EVENING;
                answer.removal!.own = { here: EVENING, away: null, spare: [OTHER] };
            });
            start();
            act(() => pocket.act('delete', [packageOf('Dress')]));
            await tile('Dress');
            fireEvent.click(screen.getAllByRole('button', { name: 'Used by 1' })[0]);
            expect(screen.getByText('Your own files will stop working properly without it')).toBeTruthy();
            fireEvent.click(button('Delete 1 package…'));
            expect(screen.getByText('1 of your own files will stop working properly')).toBeTruthy();
            expect(screen.getByText(/^Evening uses something you are removing\. other still has a copy/)).toBeTruthy();
            expect((button('Move 1 file to the Recycle Bin') as HTMLButtonElement).disabled).toBe(false);
        });

        it('tells another device only that there are some', async () => {
            const hidden = { files: [], count: 0 };
            change(answer => {
                answer.ownFiles = 'done';
                if (answer.mode !== 'delete') return;
                answer.rows[0].copies[0].ownUse = hidden;
                answer.removal!.own = { here: hidden, away: null, spare: [] };
            });
            start();
            act(() => pocket.act('delete', [packageOf('Dress')]));
            expect(await screen.findByRole('button', { name: 'Your own files' })).toBeTruthy();
            fireEvent.click(button('Delete 1 package…'));
            expect(screen.getByText('Your own files will stop working properly')).toBeTruthy();
            expect(screen.getByText(/^They use something you are removing/)).toBeTruthy();
        });

        it('says when it cannot know yet', async () => {
            change(answer => { answer.ownFiles = 'reading'; });
            start();
            act(() => pocket.act('disable', [packageOf('Dress')], { includesDependencies: true }));
            expect(await screen.findByText(/still being read/)).toBeTruthy();
            expect(screen.getByText('Left out until your own files are read')).toBeTruthy();
            expect(screen.getByRole('switch', { name: 'Even if other packages or your own files use them' })).toBeTruthy();
        });
    });

    it('leaves dependencies out with the package that brought them', async () => {
        start();
        act(() => pocket.act('install', [packageOf('Dress'), packageOf('Shoes')]));
        expect(await isTicked('Cloth')).toBe(true);
        expect(screen.getByRole('checkbox', { name: /^other/ }).getAttribute('aria-checked')).toBe('true');
        fireEvent.click(await tile('Dress'));
        await waitFor(async () => expect(await isTicked('Cloth')).toBe(false));
        expect(button('Install 1 package')).toBeTruthy();
        fireEvent.click(await tile('Dress'));
        await waitFor(() => expect(button('Install 3 packages')).toBeTruthy());
    });

    it('keeps other packages in the pocket out of a direct action, and can include them', async () => {
        start();
        act(() => pocket.addToPocket([packageOf('Shoes')]));
        act(() => pocket.act('disable', [packageOf('Dress')]));
        const note = await screen.findByText(/Another package is in your pocket/);
        expect(screen.queryByRole('checkbox', { name: 'Shoes' })).toBeNull();
        fireEvent.click(within(note.parentElement!).getByRole('button', { name: 'Include it' }));
        expect(await isTicked('Shoes')).toBe(true);
        expect(await isTicked('Dress')).toBe(true);
    });

    it('takes what worked out of the pocket and keeps what failed', async () => {
        const view = start();
        act(() => pocket.addToPocket([packageOf('Dress'), packageOf('Shoes')]));
        act(() => pocket.openPocket('disable'));
        fireEvent.click(await screen.findByRole('button', { name: 'Disable 2 packages' }));
        await settle();
        jobsContext.jobs = [job({ kind: 'disable', state: 'ended', finished: 1, failures: [{ name: 'Shoes.var', key: `${MAIN}/Shoes.var`, trouble: 'busy' }] })];
        view.rerender(tree());
        expect(await screen.findByRole('heading', { name: 'Not everything worked' })).toBeTruthy();
        expect(pocket.pocket).toEqual([`${MAIN}/Shoes.var`]);
        expect(selection.clearSelection).toHaveBeenCalled();
        fireEvent.click(button('Try again'));
        expect(jobsContext.continueJob).toHaveBeenCalledWith('job');
    });

    it('says when something in the pocket is gone, without dropping it by itself', async () => {
        start();
        act(() => pocket.addToPocket([packageOf('Shoes'), packageOf('Vanished')]));
        act(() => pocket.openPocket());
        expect(await screen.findByText(/1 package cannot be found right now/)).toBeTruthy();
        expect(pocket.pocket).toHaveLength(2);
        fireEvent.click(button('Take it out'));
        expect(pocket.pocket).toEqual([`${MAIN}/Shoes.var`]);
    });

    it('shows why a plan could not be made and runs nothing', async () => {
        start();
        plan.mockRejectedValueOnce(new Error('The index is not ready'));
        act(() => pocket.act('disable', [packageOf('Shoes')]));
        expect((await screen.findByRole('alert')).textContent).toBe('The index is not ready');
    });
});
