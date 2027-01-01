import { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ScreenProvider } from '../../context/ScreenContext';
import { HostError } from '../../services/host';
import { Needed, OnlineListing } from '../../services/discover';
import { fullAccess } from '../../test/fakePocket';
import { VarPackage } from '../../types';
import { offerKey } from '../pocket/pocketContent';
import { readTyped } from './components/OnlineSearchBar';
import { markOf } from './describeListing';
import { DiscoverProvider, useDiscover, useOnlineCategories } from './DiscoverContext';
import { DiscoverScreen } from './DiscoverScreen';
import { FindMissingDialog } from './FindMissingDialog';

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
const wrapper = ({ children }: { children: ReactNode }) => <ScreenProvider><DiscoverProvider>{children}</DiscoverProvider></ScreenProvider>;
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
        expect(lastQuery()).toMatchObject({ list: 'missing', library: MAIN, page: 1 });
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
        fireEvent.change(input, { target: { value: 'red hair creator:Someone' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        await waitFor(() => expect(lastQuery()).toMatchObject({ text: 'red hair', creator: 'Someone' }));
        expect(input).toHaveValue('red hair');
        fireEvent.click(screen.getByRole('button', { name: 'Remove creator:Someone' }));
        await waitFor(() => expect(lastQuery()).toMatchObject({ text: 'red hair', creator: '' }));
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

    it('reads categories the way they are written in the library', () => {
        expect(readTyped('type:look tag:"long hair" blue')).toEqual({ text: 'blue', types: ['Look'], tag: 'long hair' });
        expect(readTyped('just words')).toEqual({ text: 'just words' });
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
