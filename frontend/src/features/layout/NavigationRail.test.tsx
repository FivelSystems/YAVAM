import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

const button = (name: string) => screen.getByRole('button', { name });
const isPressed = (name: string) => button(name).getAttribute('aria-pressed') === 'true';

describe('NavigationRail', () => {
    beforeEach(() => { query = ''; });

    it('shows one category at a time and keeps the other filters', () => {
        query = 'creator:someone type:hair type:morph';
        render(<NavigationRail onOpenSettings={() => {}} />);
        expect(isPressed('Hair')).toBe(true);

        fireEvent.click(button('Looks'));

        expect(isPressed('Looks')).toBe(true);
        expect(isPressed('Hair')).toBe(false);
        expect(query.toLowerCase()).toBe('creator:someone type:look');
    });

    it('shows everything again when the active category is pressed', () => {
        query = 'type:scene';
        render(<NavigationRail onOpenSettings={() => {}} />);
        fireEvent.click(button('Scenes'));
        expect(query).toBe('');
        expect(isPressed('Scenes')).toBe(false);
    });

    it('shows every category again from the Library button', () => {
        query = 'creator:someone type:scene';
        render(<NavigationRail onOpenSettings={() => {}} />);
        fireEvent.click(button('Library'));
        expect(query).toBe('creator:someone');
    });

    it.each(['Creators', 'Discover', 'Cleanup', 'Pocket'])('marks %s as coming soon and does nothing when pressed', label => {
        query = 'type:scene';
        render(<NavigationRail onOpenSettings={() => {}} />);
        const planned = button(`${label}, coming soon`);
        expect(planned.getAttribute('aria-disabled')).toBe('true');
        expect(planned.title).toBe(`${label}: coming soon`);
        fireEvent.click(planned);
        expect(query).toBe('type:scene');
    });

    it('opens and closes the library list from the same button', () => {
        render(<NavigationRail onOpenSettings={() => {}} />);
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

    it('opens the settings', () => {
        const onOpenSettings = vi.fn();
        render(<NavigationRail onOpenSettings={onOpenSettings} />);
        fireEvent.click(button('Settings'));
        expect(onOpenSettings).toHaveBeenCalled();
    });
});
