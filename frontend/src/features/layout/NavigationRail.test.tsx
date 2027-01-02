import { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ScreenProvider } from '../../context/ScreenContext';
import { fakePocket } from '../../test/fakePocket';
import { NavigationRail } from './NavigationRail';

let query = '';
vi.mock('../../context/FilterContext', () => ({
    useFilterContext: () => {
        const [searchQuery, setQuery] = useState(query);
        return { searchQuery, setSearchQuery: (next: string) => { query = next; setQuery(next); } };
    },
}));
vi.mock('../../context/LibraryContext', () => ({
    useLibraryContext: () => ({ libraries: ['C:\\VaM\\Main'], shownLibraries: ['C:\\VaM\\Main'], activeLibraryPath: 'C:\\VaM\\Main', isMixed: false, nameOf: () => 'Main' }),
}));
vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => ({ scanReport: null }) }));
vi.mock('../pocket/PocketContext', () => ({ usePocket: () => fakePocket }));
vi.mock('../discover/DiscoverContext', () => ({
    useOnlineCategories: () => {
        const [type, setType] = useState('');
        return { isActive: (candidate: string) => candidate === type, isShowingAll: !type, showAll: () => setType(''), pick: setType };
    },
}));
let isGuest = false;
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ isGuest }) }));
const openWindow = vi.fn();
vi.mock('../library-manager/LibraryWindowContext', () => ({ useLibraryWindow: () => ({ window: null, open: openWindow }) }));

const shortcuts: Record<string, () => void> = {};
vi.mock('../../context/KeybindContext', () => ({
    useKeybind: () => ({ definitions: [{ id: 'toggle_menu_names', defaultKeys: ['B'] }] }),
    useKeybindSubscription: (id: string, onPress: () => void) => { shortcuts[id] = onPress; },
}));

const renderRail = () => render(<NavigationRail />, { wrapper: ScreenProvider });
const button = (name: string) => screen.getByRole('button', { name });
const isPressed = (name: string) => button(name).getAttribute('aria-pressed') === 'true';

describe('NavigationRail', () => {
    beforeEach(() => { query = ''; localStorage.clear(); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('shows one category at a time and keeps the other filters', () => {
        query = 'creator:someone type:hair type:morph';
        renderRail();
        expect(isPressed('Hair')).toBe(true);

        fireEvent.click(button('Looks'));

        expect(isPressed('Looks')).toBe(true);
        expect(isPressed('Hair')).toBe(false);
        expect(query.toLowerCase()).toBe('creator:someone type:look');
    });

    it('shows everything again when the active category is pressed', () => {
        query = 'type:scene';
        renderRail();
        fireEvent.click(button('Scenes'));
        expect(query).toBe('');
        expect(isPressed('Scenes')).toBe(false);
    });

    it.each(['ctrlKey', 'metaKey'])('adds and removes categories with %s, and a plain click goes back to one', modifier => {
        query = 'creator:someone type:look';
        renderRail();

        fireEvent.click(button('Hair'), { [modifier]: true });
        expect(query).toBe('creator:someone type:look type:Hair');
        expect(isPressed('Looks') && isPressed('Hair')).toBe(true);

        fireEvent.click(button('Looks'), { [modifier]: true });
        expect(query).toBe('creator:someone type:Hair');

        fireEvent.click(button('Scenes'), { [modifier]: true });
        fireEvent.click(button('Hair'));
        expect(query).toBe('creator:someone type:Hair');
        expect(isPressed('Scenes')).toBe(false);

        fireEvent.click(button('Hair'), { [modifier]: true });
        expect(query).toBe('creator:someone');
    });

    it('shows every category again from the Library button', () => {
        query = 'creator:someone type:scene';
        renderRail();
        fireEvent.click(button('Library'));
        expect(query).toBe('creator:someone');
    });

    it('marks a planned screen as coming soon and does nothing when pressed', () => {
        query = 'type:scene';
        renderRail();
        const planned = button('Creators, coming soon');
        expect(planned.getAttribute('aria-disabled')).toBe('true');
        expect(planned.title).toBe('Creators: coming soon');
        fireEvent.click(planned);
        expect(query).toBe('type:scene');
    });

    it('names the open library and opens the libraries window', () => {
        renderRail();
        fireEvent.click(button('Libraries, now Main'));
        expect(openWindow).toHaveBeenCalledExactlyOnceWith('libraries');
    });

    it('shows names until folded, and remembers the choice', () => {
        const { unmount } = renderRail();
        expect(screen.getByText('Scenes')).toBeTruthy();
        expect(screen.getByText('Main')).toBeTruthy();

        fireEvent.click(button('Fold the menu'));
        expect(screen.queryByText('Scenes')).toBeNull();
        expect(button('Scenes')).toBeTruthy();
        unmount();

        renderRail();
        expect(screen.queryByText('Scenes')).toBeNull();
        act(() => shortcuts.toggle_menu_names());
        expect(screen.getByText('Scenes')).toBeTruthy();
    });

    it('shows the name of a pointed-at icon only while folded', () => {
        renderRail();
        fireEvent.pointerMove(button('Creators, coming soon'));
        expect(screen.queryByText('Creators: coming soon')).toBeNull();

        fireEvent.click(button('Fold the menu'));
        fireEvent.pointerMove(button('Creators, coming soon'));
        expect(screen.getByText('Creators: coming soon')).toBeTruthy();
        fireEvent.pointerLeave(screen.getByRole('navigation'));
        expect(screen.queryByText('Creators: coming soon')).toBeNull();
    });

    it('keeps the name up between two icons, and drops it when the pointer rests on empty space', () => {
        renderRail();
        fireEvent.click(button('Fold the menu'));
        const rail = screen.getByRole('navigation');
        button('Scenes').getBoundingClientRect = () => new DOMRect(8, 100, 48, 40);

        fireEvent.pointerMove(button('Scenes'), { clientY: 120 });
        fireEvent.pointerMove(rail, { clientY: 150 });
        expect(screen.getByText('Scenes')).toBeTruthy();

        fireEvent.pointerMove(rail, { clientY: 300 });
        expect(screen.queryByText('Scenes')).toBeNull();
    });

    it('hides and shows the names by swiping on phones, apart from the desktop choice', () => {
        vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
        renderRail();
        const swipe = (from: number, to: number) => {
            fireEvent.touchStart(screen.getByRole('navigation'), { touches: [{ clientY: from }] });
            fireEvent.touchEnd(screen.getByRole('navigation'), { changedTouches: [{ clientY: to }] });
        };
        swipe(800, 790);
        expect(screen.getByText('Library')).toBeTruthy();
        swipe(800, 840);
        expect(screen.queryByText('Library')).toBeNull();
        swipe(840, 800);
        expect(screen.getByText('Library')).toBeTruthy();
        expect(localStorage.getItem('layout_menuNames')).toBeNull();
    });

    it('opens the cleanup, and Library returns to the same filters', () => {
        query = 'creator:someone type:scene';
        renderRail();
        fireEvent.click(button('Cleanup'));
        expect(button('Cleanup').getAttribute('aria-current')).toBe('page');
        expect(isPressed('Scenes')).toBe(false);

        fireEvent.click(button('Library'));
        expect(button('Library').getAttribute('aria-current')).toBe('page');
        expect(query).toBe('creator:someone type:scene');
    });

    it.each(['Scenes', 'Hair'])('returns from the cleanup to the library showing %s', label => {
        query = 'type:scene';
        renderRail();
        fireEvent.click(button('Cleanup'));
        fireEvent.click(button(label));
        expect(isPressed(label)).toBe(true);
        expect(button('Cleanup').getAttribute('aria-current')).toBeNull();
    });

    it('picks categories for what is online while Discover is open, apart from those of the library', () => {
        query = 'type:scene';
        renderRail();
        fireEvent.click(button('Discover'));
        expect(isPressed('Scenes')).toBe(false);
        fireEvent.click(button('Hair'));
        expect(isPressed('Hair')).toBe(true);
        expect(button('Discover').getAttribute('aria-current')).toBe('page');

        fireEvent.click(button('Library'));
        expect(query).toBe('type:scene');
        expect(isPressed('Scenes')).toBe(true);
    });

    it('says how much is in the pocket and opens it', () => {
        fakePocket.pocketCount = 2;
        renderRail();
        fireEvent.click(button('Pocket, 2 packages'));
        expect(fakePocket.openPocket).toHaveBeenCalled();
        fakePocket.pocketCount = 0;
    });

    it('offers a guest only what a guest can use', () => {
        isGuest = true;
        renderRail();
        for (const name of ['Discover', 'Cleanup', 'Pocket']) expect(screen.queryByRole('button', { name })).toBeNull();
        expect(button('Library')).toBeTruthy();
        expect(button('Settings')).toBeTruthy();
        isGuest = false;
    });

    it('opens the settings', () => {
        renderRail();
        fireEvent.click(button('Settings'));
        expect(button('Settings').getAttribute('aria-current')).toBe('page');
    });
});
