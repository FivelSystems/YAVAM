import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { buildMatcher, parseSearchQuery } from '../../utils/search';
import { fakePocket, fullAccess } from '../../test/fakePocket';
import { FilterToolbar } from './FilterToolbar';

const shared = vi.hoisted(() => ({
    query: '',
    packages: [] as any[],
    listeners: new Set<() => void>(),
    pressShortcut: (_e: any) => {},
    setQuery(next: string) { this.query = next; this.listeners.forEach(notify => notify()); },
}));
const matching = () => shared.packages.filter(buildMatcher(parseSearchQuery(shared.query)));

vi.mock('../../context/FilterContext', async () => {
    const { useRef, useSyncExternalStore } = await import('react');
    const subscribe = (notify: () => void) => { shared.listeners.add(notify); return () => { shared.listeners.delete(notify); }; };
    return {
        useFilterContext: () => ({
            searchQuery: useSyncExternalStore(subscribe, () => shared.query),
            setSearchQuery: (next: string) => shared.setQuery(next),
            filteredPkgs: matching(),
            inputRef: useRef(null),
            sortMode: 'name-asc',
            handleSortChange: vi.fn(),
        }),
    };
});
vi.mock('../../context/PackageContext', () => ({
    usePackageContext: () => ({ packages: shared.packages, availableTags: [], creatorStatus: {}, typeStatus: {}, loading: false, scanPackages: vi.fn() }),
}));
vi.mock('../../context/KeybindContext', () => ({
    useKeybindSubscription: (_id: string, callback: (e: any) => void) => { shared.pressShortcut = callback; },
}));
vi.mock('../pocket/PocketContext', () => ({ usePocket: () => fakePocket }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ activeLibraryPath: 'C:/lib', libraries: ['C:/lib'], libraryOf: () => 'C:/lib' }) }));
vi.mock('../../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => fullAccess }));
vi.mock('./LibrarySwitcher', () => ({ LibrarySwitcher: () => <button>Libraries</button> }));

const pkg = (name: string, overrides: object = {}) => ({
    filePath: `C:/lib/Creator.${name}.1.var`, fileName: `Creator.${name}.1.var`, size: 1, type: 'Look', isEnabled: true, isCorrupt: false,
    meta: { creator: 'Creator', packageName: name, version: '1', dependencies: {} }, ...overrides,
});
const onAddFiles = vi.fn();
const toolbar = <FilterToolbar viewMode="grid" setViewMode={() => {}} gridSize={200} setGridSize={() => {}} onAddFiles={onAddFiles} />;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (el: HTMLElement) => { fireEvent.mouseDown(el); fireEvent.click(el); };
const openFilters = () => { press(button('Filters')); return within(screen.getByRole('dialog', { name: 'Filters' })); };
const isPressed = (el: HTMLElement) => el.getAttribute('aria-pressed') === 'true';

const usePhoneWidth = () => {
    window.matchMedia = ((media: string) => ({ media, matches: media === '(max-width: 767px)', addEventListener() {}, removeEventListener() {} })) as any;
};

describe('FilterToolbar', () => {
    beforeEach(() => {
        shared.query = '';
        shared.packages = [pkg('Fine'), pkg('Off', { isEnabled: false })];
        fakePocket.act.mockClear();
    });
    // @ts-ignore
    afterEach(() => { delete window.matchMedia; });

    it('keeps filters behind one button and out of the page until it is pressed', () => {
        render(toolbar);
        expect(screen.queryByText('Status')).toBeNull();
        press(openFilters().getByRole('button', { name: 'Disabled, 1' }));
        expect(shared.query).toBe('status:disabled');
        expect(screen.getByText('1 of 2')).toBeInTheDocument();
    });

    it('writes what is picked into the search bar as a search term, and removes it there', () => {
        render(toolbar);
        press(openFilters().getByRole('button', { name: 'Disabled, 1' }));
        press(button('Remove status:disabled'));
        expect(shared.query).toBe('');
    });

    it('marks what was typed in the search bar as picked in the panel', () => {
        render(toolbar);
        fireEvent.change(screen.getByLabelText('Search packages'), { target: { value: 'status:enabled status:disabled' } });
        expect(isPressed(openFilters().getByRole('button', { name: 'Disabled, 1' }))).toBe(true);
    });

    // #53: the option used to vanish with its last package, leaving a filter nothing could switch off.
    it('keeps an emptied status listed while it is filtered by', () => {
        shared.query = 'status:enabled';
        shared.packages = [pkg('Off', { isEnabled: false })];
        render(toolbar);
        const enabled = openFilters().getByRole('button', { name: 'Enabled, 0' });
        expect(enabled).toHaveTextContent('0');
        press(enabled);
        expect(shared.query).toBe('');
    });

    // #56: these used to be missing in browsers.
    it('offers rating and favourites without the desktop bridge', () => {
        // @ts-ignore
        delete window.go;
        shared.packages = [pkg('Loved', { isFavorite: true })];
        render(toolbar);
        const panel = openFilters();
        press(panel.getByTitle('Rate 4 stars'));
        press(panel.getByRole('button', { name: 'Favourites, 1' }));
        expect(shared.query).toBe('rating:4 favorite:true');
    });

    it('recognises the term the suggestions offer for missing dependencies', () => {
        shared.packages = [pkg('Missing', { missingDeps: ['a'] })];
        render(toolbar);
        fireEvent.change(screen.getByLabelText('Search packages'), { target: { value: 'status:missing' } });
        expect(isPressed(openFilters().getByRole('button', { name: 'Missing dependencies, 1' }))).toBe(true);
    });

    it('colours the counts of problems and of licenses that cannot be downloaded again', () => {
        shared.packages = [pkg('Paid', { licenseType: 'PC', missingDeps: ['a'] }), pkg('Free', { licenseType: 'CC BY', isDuplicate: true })];
        render(toolbar);
        const panel = openFilters();
        const countClass = (name: string) => panel.getByRole('button', { name }).querySelector('span')?.className;
        expect(countClass('PC, 1')).toContain('text-warning');
        expect(countClass('CC BY, 1')).not.toContain('text-warning');
        expect(countClass('Missing dependencies, 1')).toContain('text-danger');
        expect(countClass('Obsolete, 1')).toContain('text-warning');
    });

    it('marks an excluded value in the panel and lifts the exclusion when pressed', () => {
        shared.query = '-status:disabled';
        render(toolbar);
        press(openFilters().getByRole('button', { name: 'Not Disabled, 1' }));
        expect(shared.query).toBe('');
    });

    it('closes the panel from its last button only on phones', () => {
        const { unmount } = render(toolbar);
        openFilters();
        expect(screen.queryByRole('button', { name: /^Show 2/ })).toBeNull();
        unmount();
        usePhoneWidth();
        render(toolbar);
        openFilters();
        press(button('Show 2 packages'));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    describe('need attention', () => {
        it('is absent when nothing needs attention', () => {
            render(toolbar);
            expect(screen.queryByRole('button', { name: /need attention/ })).toBeNull();
        });

        it('shows exactly the packages it counts, whatever status was picked, and undoes itself', () => {
            shared.packages.push(
                pkg('Missing', { missingDeps: ['a'] }), pkg('Old', { isDuplicate: true }),
                pkg('Copy', { isExactDuplicate: true, isDuplicate: true }), pkg('Broken', { isCorrupt: true }),
            );
            shared.query = 'status:enabled';
            render(toolbar);
            press(button('4 need attention'));
            expect(matching().map(p => p.meta.packageName)).toEqual(['Missing', 'Old', 'Copy', 'Broken']);
            expect(isPressed(button('4 need attention'))).toBe(true);
            press(button('4 need attention'));
            expect(shared.query).toBe('');
        });
    });

    it('runs a bulk action from the right-click menu of a filter value', () => {
        render(toolbar);
        fireEvent.contextMenu(openFilters().getByRole('button', { name: 'Creator, 2' }));
        press(screen.getByRole('menuitem', { name: 'Disable 1…' }));
        expect(fakePocket.act).toHaveBeenCalledWith('disable', [shared.packages[0]]);
    });

    it('opens with the shortcut, then leaves the key to move inside the panel', () => {
        render(toolbar);
        const tab = { preventDefault: vi.fn() };
        act(() => shared.pressShortcut(tab));
        expect(screen.getByRole('dialog', { name: 'Filters' })).toHaveFocus();
        act(() => shared.pressShortcut(tab));
        expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
        expect(tab.preventDefault).toHaveBeenCalledTimes(1);
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('stays open while the grid scrolls behind it', () => {
        render(toolbar);
        openFilters();
        fireEvent.scroll(document.body);
        expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument();
        fireEvent.mouseDown(document.body);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('offers to add files where they may not be dropped', () => {
        render(toolbar);
        press(button('Add files'));
        expect(onAddFiles).toHaveBeenCalled();
        cleanup();
        (window as any).go = { main: { App: {} } };
        render(toolbar);
        expect(screen.queryByRole('button', { name: 'Add files' })).toBeNull();
        delete (window as any).go;
    });

    it('holds libraries and categories on phones', () => {
        usePhoneWidth();
        shared.query = 'type:hair';
        render(toolbar);
        expect(button('Libraries')).toBeInTheDocument();
        expect(isPressed(button('Hair'))).toBe(true);
        press(button('All'));
        expect(shared.query).toBe('');
        press(button('Scenes'));
        expect(shared.query.toLowerCase()).toBe('type:scene');
    });
});
