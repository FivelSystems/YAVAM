import { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NavigationRail } from './NavigationRail';

let query = '';
vi.mock('../../context/FilterContext', () => ({
    useFilterContext: () => {
        const [searchQuery, setQuery] = useState(query);
        return { searchQuery, setSearchQuery: (next: string) => { query = next; setQuery(next); } };
    },
}));
vi.mock('../../context/LibraryContext', () => ({
    useLibraryContext: () => ({ libraries: ['C:\\VaM\\Main'], activeLibIndex: 0 }),
}));
vi.mock('../library/LibraryList', () => ({
    LibraryList: ({ onDone }: { onDone: () => void }) => <button onClick={onDone}>pick a library</button>,
}));

const shortcuts: Record<string, () => void> = {};
vi.mock('../../context/KeybindContext', () => ({
    useKeybind: () => ({ definitions: [{ id: 'toggle_menu_names', defaultKeys: ['B'] }] }),
    useKeybindSubscription: (id: string, onPress: () => void) => { shortcuts[id] = onPress; },
}));

const button = (name: string) => screen.getByRole('button', { name });
const isPressed = (name: string) => button(name).getAttribute('aria-pressed') === 'true';

describe('NavigationRail', () => {
    beforeEach(() => { query = ''; localStorage.clear(); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('shows one category at a time and keeps the other filters', () => {
        query = 'creator:someone type:hair type:morph';
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        expect(isPressed('Hair')).toBe(true);

        fireEvent.click(button('Looks'));

        expect(isPressed('Looks')).toBe(true);
        expect(isPressed('Hair')).toBe(false);
        expect(query.toLowerCase()).toBe('creator:someone type:look');
    });

    it('shows everything again when the active category is pressed', () => {
        query = 'type:scene';
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        fireEvent.click(button('Scenes'));
        expect(query).toBe('');
        expect(isPressed('Scenes')).toBe(false);
    });

    it.each(['ctrlKey', 'metaKey'])('adds and removes categories with %s, and a plain click goes back to one', modifier => {
        query = 'creator:someone type:look';
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);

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
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        fireEvent.click(button('Library'));
        expect(query).toBe('creator:someone');
    });

    it.each(['Creators', 'Discover', 'Pocket'])('marks %s as coming soon and does nothing when pressed', label => {
        query = 'type:scene';
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        const planned = button(`${label}, coming soon`);
        expect(planned.getAttribute('aria-disabled')).toBe('true');
        expect(planned.title).toBe(`${label}: coming soon`);
        fireEvent.click(planned);
        expect(query).toBe('type:scene');
    });

    it('opens and closes the library list from the same button', () => {
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        const trigger = button('Libraries, now Main');
        const press = () => { fireEvent.mouseDown(trigger); fireEvent.click(trigger); };

        press();
        expect(screen.getByRole('dialog', { name: 'Libraries' })).toBeTruthy();
        press();
        expect(screen.queryByRole('dialog')).toBeNull();

        press();
        fireEvent.click(screen.getByText('pick a library'));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('shows names until folded, and remembers the choice', () => {
        const { unmount } = render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        expect(screen.getByText('Scenes')).toBeTruthy();
        expect(screen.getByText('Main')).toBeTruthy();

        fireEvent.click(button('Fold the menu'));
        expect(screen.queryByText('Scenes')).toBeNull();
        expect(button('Scenes')).toBeTruthy();
        unmount();

        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        expect(screen.queryByText('Scenes')).toBeNull();
        act(() => shortcuts.toggle_menu_names());
        expect(screen.getByText('Scenes')).toBeTruthy();
    });

    it('shows the name of a pointed-at icon only while folded', () => {
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
        fireEvent.pointerMove(button('Creators, coming soon'));
        expect(screen.queryByText('Creators: coming soon')).toBeNull();

        fireEvent.click(button('Fold the menu'));
        fireEvent.pointerMove(button('Creators, coming soon'));
        expect(screen.getByText('Creators: coming soon')).toBeTruthy();
        fireEvent.pointerLeave(screen.getByRole('navigation'));
        expect(screen.queryByText('Creators: coming soon')).toBeNull();
    });

    it('keeps the name up between two icons, and drops it when the pointer rests on empty space', () => {
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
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
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={() => {}} />);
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

    it('opens the cleanup', () => {
        const onOpenCleanup = vi.fn();
        render(<NavigationRail onOpenCleanup={onOpenCleanup} onOpenSettings={() => {}} />);
        fireEvent.click(button('Cleanup'));
        expect(onOpenCleanup).toHaveBeenCalledOnce();
    });

    it('opens the settings', () => {
        const onOpenSettings = vi.fn();
        render(<NavigationRail onOpenCleanup={() => {}} onOpenSettings={onOpenSettings} />);
        fireEvent.click(button('Settings'));
        expect(onOpenSettings).toHaveBeenCalled();
    });
});
