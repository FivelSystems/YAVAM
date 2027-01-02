import { ReactNode, useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { KeybindProvider } from '../../context/KeybindContext';
import { ScreenProvider, useScreenContext } from '../../context/ScreenContext';
import { HostError } from '../../services/host';
import { Needed, OnlineListing } from '../../services/discover';
import { fullAccess } from '../../test/fakePocket';
import { VarPackage } from '../../types';
import { offerKey } from '../pocket/pocketContent';
import { markOf } from './describeListing';
import { DiscoverProvider, useDiscover, useOnlineCategories } from './DiscoverContext';
import { DiscoverScreen } from './DiscoverScreen';
import { FindMissingDialog } from './FindMissingDialog';
import { fitToHub, readOnlineFilters } from './onlineQuery';

const MAIN = 'C:\\Main';
const service = vi.hoisted(() => ({
    fetchIsOnline: vi.fn(), setOnline: vi.fn(), browseOnline: vi.fn(), countOnline: vi.fn(), describeOnline: vi.fn(), findMissing: vi.fn(), tryHubAgain: vi.fn(async () => undefined), openWebPage: vi.fn(),
}));
const actions = vi.hoisted(() => ({ planAction: vi.fn(), startAction: vi.fn() }));
const pocket = vi.hoisted(() => ({ pocket: [], isInPocket: () => false, addKeysToPocket: vi.fn(), dropFromPocket: vi.fn(), actOn: vi.fn() }));
const host = vi.hoisted(() => ({ isHost: true }));
const addToast = vi.fn();

vi.mock('../../services/discover', async original => ({ ...await original<object>(), ...service }));
vi.mock('../../services/actions', () => actions);
vi.mock('../../services/host', async original => ({ ...await original<object>(), isHost: () => host.isHost, onHostEvent: () => () => {} }));
vi.mock('../../context/ToastContext', () => ({ useToasts: () => ({ addToast }) }));
vi.mock('../../context/JobsContext', () => { const activeJobs = [{ downloads: ['Coming.Soon.1.var'] }]; return { useJobs: () => ({ activeJobs }) }; });
vi.mock('../../context/PackageContext', () => { const value = { packages: [], availableTags: ['long hair'] }; return { usePackageContext: () => value }; });
vi.mock('../../context/FilterContext', () => ({ useFilterContext: () => ({ itemsPerPage: 50, locatePackage: vi.fn() }) }));
vi.mock('../../context/LibraryContext', () => {
    const value = { libraries: ['C:\\Main', 'D:\\Other'], shownLibraries: ['C:\\Main'], activeLibraryPath: 'C:\\Main', isMixed: false, nameOf: (path: string) => path.slice(3), libraryOf: () => 'C:\\Main', openLibrary: vi.fn() };
    return { useLibraryContext: () => value };
});
vi.mock('../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => fullAccess }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock('../library-manager/LibraryWindowContext', () => ({ useLibraryWindow: () => ({ open: vi.fn() }) }));
vi.mock('../pocket/PocketContext', () => ({ usePocket: () => pocket }));

const listing = (id: string, extra: Partial<OnlineListing> = {}): OnlineListing => ({
    id, fileName: `${id}.var`, title: id, tagLine: '', creator: 'Someone', version: '1', type: 'Look', licenseType: 'CC BY', size: 10, imageUrl: '', resourceId: 1, pageUrl: 'https://example.test/1',
    price: 'free', canDownload: true, downloads: 0, updatedAt: 0, installedIn: [], installedPath: '', installedVersion: '', hasUpdate: false, neededBy: 0, ...extra,
});
const privacy = { censorThumbnails: false, blurAmount: 0, hidePackageNames: false, hideCreatorNames: false };
const view = { viewMode: 'grid' as const, setViewMode: vi.fn(), gridSize: 150, setGridSize: vi.fn() };
const OnDiscover = ({ children }: { children: ReactNode }) => {
    const { setScreen } = useScreenContext();
    useEffect(() => setScreen('discover'), [setScreen]);
    return <>{children}</>;
};
const wrapper = ({ children }: { children: ReactNode }) => <KeybindProvider><ScreenProvider><OnDiscover><DiscoverProvider>{children}</DiscoverProvider></OnDiscover></ScreenProvider></KeybindProvider>;
const lastQuery = () => service.browseOnline.mock.calls[service.browseOnline.mock.calls.length - 1][0];

beforeEach(() => {
    vi.clearAllMocks();
    host.isHost = true;
    service.fetchIsOnline.mockResolvedValue(true);
    service.setOnline.mockResolvedValue(undefined);
    service.browseOnline.mockResolvedValue({ listings: [listing('A.Look.1'), listing('A.Paid.1', { price: 'paid', canDownload: false })], total: 2, perPage: 50 });
    service.countOnline.mockResolvedValue({ missing: 2, updates: 0 });
    service.describeOnline.mockResolvedValue({ ...listing('A.Look.1'), dependencies: [], missingFor: [] });
});

describe('DiscoverScreen', () => {
    it('asks nothing online before someone agrees to it', async () => {
        service.fetchIsOnline.mockResolvedValue(false);
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        fireEvent.click(await screen.findByRole('button', { name: 'Go online' }));
        await screen.findByText('A.Look.1');
        expect(service.setOnline).toHaveBeenCalledExactlyOnceWith(true);
        expect(service.setOnline.mock.invocationCallOrder[0]).toBeLessThan(service.browseOnline.mock.invocationCallOrder[0]);
    });

    it('leaves turning it on to the computer', async () => {
        host.isHost = false;
        service.fetchIsOnline.mockResolvedValue(false);
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        expect(await screen.findByText('Turn it on at the computer first.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Go online' })).toBeNull();
    });

    it('offers to try again while the Hub is down', async () => {
        service.browseOnline.mockRejectedValueOnce(new HostError('down', 502, 'hub-down'));
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        expect(await screen.findByText('The VaM Hub isn’t answering')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByText('A.Look.1')).toBeInTheDocument();
    });

    it('installs what is shown of a list, without what only its creator has', async () => {
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        service.browseOnline.mockResolvedValue({ listings: [listing('A.Look.1'), listing('B.Hat.2'), listing('Coming.Soon.1'), listing('A.Paid.1', { canDownload: false })], total: 4, perPage: 50 });
        fireEvent.click(await screen.findByRole('button', { name: '2 missing here' }));
        fireEvent.click(await screen.findByRole('button', { name: 'Install these 2…' }));
        expect(lastQuery()).toMatchObject({ lists: ['missing'], library: MAIN, page: 1 });
        expect(pocket.actOn).toHaveBeenCalledExactlyOnceWith('install', [offerKey('A.Look.1'), offerKey('B.Hat.2')]);
    });

    it('shows details and installs from there', async () => {
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        fireEvent.click(await screen.findByText('A.Look.1'));
        expect(await screen.findByText('No dependencies.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Install…' }));
        expect(pocket.actOn).toHaveBeenCalledWith('install', [offerKey('A.Look.1')]);
    });

    it('installs an update although an older version is here', async () => {
        const update = listing('A.Look.3', { version: '3', hasUpdate: true, installedIn: [MAIN], installedVersion: '1' });
        service.browseOnline.mockResolvedValue({ listings: [update], total: 1, perPage: 50 });
        service.describeOnline.mockResolvedValue({ ...update, dependencies: [], missingFor: [] });
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        fireEvent.click(await screen.findByText('A.Look.3'));
        fireEvent.click(await screen.findByRole('button', { name: 'Install v3…' }));
        expect(pocket.actOn).toHaveBeenCalledExactlyOnceWith('install', [offerKey('A.Look.3')]);
    });

    it('searches with Enter and takes terms out of the text', async () => {
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        const input = await screen.findByRole('textbox', { name: 'Search the VaM Hub' });
        const before = service.browseOnline.mock.calls.length;
        fireEvent.change(input, { target: { value: 'red hair creator:Some' } });
        fireEvent.change(input, { target: { value: 'red hair creator:Someone' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        await waitFor(() => expect(lastQuery()).toMatchObject({ text: 'red hair', creator: 'Someone' }));
        expect(service.browseOnline.mock.calls.slice(before).map(([query]) => query.creator)).not.toContain('Some');
        expect(input).toHaveValue('red hair');
        fireEvent.click(screen.getByRole('button', { name: 'Remove creator:Someone' }));
        await waitFor(() => expect(lastQuery()).toMatchObject({ text: 'red hair', creator: '' }));
    });
});

describe('moving around', () => {
    const PER_PAGE = 3;
    const names = ['A.One.1', 'A.Two.1', 'A.Three.1', 'A.Four.1', 'A.Five.1'];
    const press = (key: string, modifiers: { ctrlKey?: boolean; shiftKey?: boolean } = {}) => act(async () => { fireEvent.keyDown(window, { key, ...modifiers }); });
    const card = (id: string) => document.getElementById(`online-${id}`)!;
    const openTitle = () => document.querySelector('h2')?.textContent;
    const ticked = () => names.filter(id => card(id)?.querySelector('[role=checkbox]')?.getAttribute('aria-checked') === 'true');

    beforeEach(async () => {
        service.browseOnline.mockImplementation(async ({ page }: { page: number }) => ({ listings: names.slice((page - 1) * PER_PAGE, page * PER_PAGE).map(id => listing(id)), total: names.length, perPage: PER_PAGE }));
        service.describeOnline.mockImplementation(async (_library: string, id: string) => ({ ...listing(id), dependencies: [], missingFor: [] }));
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        await screen.findByText('A.One.1');
    });

    it('walks with the arrows, over the end of a page and back', async () => {
        fireEvent.click(card('A.Two.1'));
        await press('ArrowRight');
        expect(openTitle()).toBe('A.Three.1');
        await press('ArrowRight');
        await waitFor(() => expect(openTitle()).toBe('A.Four.1'));
        await press('ArrowLeft');
        await waitFor(() => expect(openTitle()).toBe('A.Three.1'));
        await press('Escape');
        await waitFor(() => expect(openTitle()).toBeUndefined());
    });

    it('turns pages and stops at the last one', async () => {
        await press('ArrowRight', { shiftKey: true });
        await screen.findByText('A.Five.1');
        await press('ArrowRight', { shiftKey: true });
        expect(lastQuery().page).toBe(2);
        await press('ArrowLeft', { shiftKey: true });
        await screen.findByText('A.One.1');
    });

    it('picks several with Ctrl, Shift and the keyboard, and keeps them on the next page', async () => {
        fireEvent.click(card('A.One.1'));
        fireEvent.click(card('A.Three.1'), { shiftKey: true });
        fireEvent.click(card('A.Two.1'), { ctrlKey: true });
        expect(ticked()).toEqual(['A.One.1', 'A.Three.1']);
        await press('ArrowRight', { shiftKey: true });
        await screen.findByText('A.Four.1');
        fireEvent.click(card('A.Four.1').querySelector('[role=checkbox]')!);
        await press('i');
        expect(pocket.actOn).toHaveBeenCalledExactlyOnceWith('install', ['A.One.1', 'A.Three.1', 'A.Four.1'].map(offerKey));
        fireEvent.click(within(screen.getByRole('toolbar', { name: 'Selected packages' })).getByRole('button', { name: 'Add to pocket' }));
        expect(pocket.addKeysToPocket).toHaveBeenCalledExactlyOnceWith(['A.One.1', 'A.Three.1', 'A.Four.1'].map(offerKey));
        expect(screen.queryByRole('toolbar', { name: 'Selected packages' })).toBeNull();
    });

    it('selects the page with Ctrl+A', async () => {
        await press('a', { ctrlKey: true });
        expect(ticked()).toEqual(names.slice(0, PER_PAGE));
    });
});

describe('categories', () => {
    const Shortcuts = () => { const { pick } = useOnlineCategories(); return <>{['Look', 'Scene'].map(type => <button key={type} onClick={e => pick(type, e)}>{type}</button>)}</>; };
    const press = (name: string, ctrlKey = false) => fireEvent.click(screen.getByRole('button', { name }), { ctrlKey });

    it('picks one, or several with Ctrl, as in the library', async () => {
        render(<><Shortcuts /><DiscoverScreen view={view} privacy={privacy} /></>, { wrapper });
        await screen.findByText('A.Look.1');
        press('Look');
        press('Scene', true);
        await waitFor(() => expect(lastQuery()).toMatchObject({ types: ['Look', 'Scene'] }));
        fireEvent.click(screen.getByRole('button', { name: 'Remove type:Look' }));
        await waitFor(() => expect(lastQuery()).toMatchObject({ types: ['Scene'] }));
        press('Look');
        await waitFor(() => expect(lastQuery()).toMatchObject({ types: ['Look'] }));
        press('Look');
        await waitFor(() => expect(lastQuery()).toMatchObject({ types: [] }));
    });
});

describe('filters', () => {
    it('keeps them together, whichever was pressed first', async () => {
        render(<DiscoverScreen view={view} privacy={privacy} />, { wrapper });
        service.countOnline.mockResolvedValue({ missing: 2, updates: 3 });
        fireEvent.click(await screen.findByRole('button', { name: '2 missing here' }));
        await waitFor(() => expect(lastQuery()).toMatchObject({ lists: ['missing'] }));
        fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
        fireEvent.click(screen.getByRole('button', { name: 'Paid' }));
        fireEvent.click(screen.getByRole('button', { name: 'Hair' }));
        await waitFor(() => expect(lastQuery()).toMatchObject({ lists: ['missing'], price: 'paid', types: ['Hair'] }));
        fireEvent.click(screen.getByRole('button', { name: 'Free' }));
        await waitFor(() => expect(lastQuery()).toMatchObject({ lists: ['missing'], price: 'free', types: ['Hair'] }));
        for (const term of ['status:needed', 'price:free', 'type:Hair']) expect(screen.getByRole('button', { name: `Remove ${term}` })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '2 missing here' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: /^Sort/ })).toBeInTheDocument();
    });
});

describe('describing', () => {
    it('says the one thing that matters most', () => {
        const label = (extra: Partial<OnlineListing>, isDownloading = false) => markOf(listing('A.B.1', extra), isDownloading)?.label ?? '';
        expect(label({})).toBe('');
        expect(label({ neededBy: 2 })).toBe('Missing here');
        expect(label({ neededBy: 2, price: 'paid', canDownload: false })).toBe('Paid · External');
        expect(label({ hasUpdate: true, price: 'paid' })).toBe('Update');
        expect(label({ installedIn: [MAIN] })).toBe('Installed');
        expect(label({ hasUpdate: true }, true)).toBe('Downloading');
    });

    it('translates the query of the search bar for the VaM Hub', () => {
        expect(readOnlineFilters('type:look type:Hair tag:"long hair" price:Paid status:needed creator:SomeOne blue -type:scene -red'))
            .toMatchObject({ text: 'blue', types: ['look', 'Hair'], tag: 'long hair', price: 'paid', lists: ['missing'], creator: 'SomeOne', excluded: { types: ['scene'], words: ['red'], lists: [] } });
        expect(readOnlineFilters('just words')).toMatchObject({ text: 'just words', lists: [], types: [], price: '' });
    });

    it('keeps the last of what the VaM Hub takes only one of', () => {
        expect(fitToHub('price:free type:look type:hair price:paid')).toBe('type:look type:hair price:paid');
        expect(fitToHub('creator:a -creator:b word')).toBe('creator:a -creator:b word');
    });
});

describe('FindMissingDialog', () => {
    const need = (packageName: string, extra: Partial<Needed> = {}): Needed => ({ declared: `C.${packageName}.1`, creator: 'C', packageName, filePath: '', library: '', id: '', size: 5, imageUrl: '', canDownload: false, isOtherVersion: false, ...extra });
    const shoes = need('Shoes', { filePath: 'D:\\Other\\C.Shoes.1.var', library: 'D:\\Other' });
    const pkg = { filePath: `${MAIN}\\A.Scene.1.var`, fileName: 'A.Scene.1.var', meta: { creator: 'A', packageName: 'Scene', version: '1' } } as VarPackage;
    const Opener = () => { const { findMissingFor } = useDiscover(); return <button onClick={() => findMissingFor(pkg)}>open</button>; };

    it('looks in the libraries first, then online only when asked, and installs what is ticked', async () => {
        service.findMissing.mockImplementation(async (_path: string, isOnline: boolean) => [shoes, need('Hat', isOnline ? { id: 'C.Hat.2', canDownload: true } : {}), need('Gone')]);
        actions.planAction.mockResolvedValue({ rows: [{ copies: [{ key: 'one', state: 'run' }, { key: 'two', state: 'locked' }] }] });
        actions.startAction.mockResolvedValue('7');
        render(<><Opener /><FindMissingDialog privacy={privacy} /></>, { wrapper });
        await act(async () => { fireEvent.click(screen.getByText('open')); });

        expect(await screen.findByRole('checkbox', { name: 'Shoes' })).toBeChecked();
        expect(screen.queryByRole('checkbox', { name: 'Hat' })).toBeNull();
        expect(service.findMissing).toHaveBeenCalledExactlyOnceWith(pkg.filePath, false);

        fireEvent.click(screen.getByRole('button', { name: 'Look online' }));
        expect(await screen.findByRole('checkbox', { name: 'Hat' })).toBeChecked();
        expect(screen.getByText('Not found')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Shoes' }));
        fireEvent.click(screen.getByRole('button', { name: 'Get 1 package' }));

        await waitFor(() => expect(actions.startAction).toHaveBeenCalled());
        expect(actions.startAction.mock.calls[0]).toEqual([expect.objectContaining({ mode: 'install', paths: [], offers: ['C.Hat.2'], targets: [MAIN] }), ['one']]);
        await waitFor(() => expect(screen.queryByText('Missing for Scene')).toBeNull());
    });
});
