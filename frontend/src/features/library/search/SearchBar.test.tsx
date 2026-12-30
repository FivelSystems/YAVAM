import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render as renderElement, screen, fireEvent } from '@testing-library/react';
import { ActiveFilters } from './ActiveFilters';
import { SearchBar } from './SearchBar';

const shared = vi.hoisted(() => ({ query: '', listeners: new Set<() => void>() }));

// One real query shared by the field and the chips below it.
vi.mock('../../../context/FilterContext', async () => {
    const React = await import('react');
    const subscribe = (notify: () => void) => { shared.listeners.add(notify); return () => { shared.listeners.delete(notify); }; };
    return {
        useFilterContext: () => ({
            searchQuery: React.useSyncExternalStore(subscribe, () => shared.query),
            setSearchQuery: (next: string) => { shared.query = next; shared.listeners.forEach(notify => notify()); },
            inputRef: React.useRef<HTMLInputElement>(null),
        }),
    };
});

beforeEach(() => { shared.query = ''; });
const render = (searchBar: React.ReactElement) => renderElement(<>{searchBar}<ActiveFilters /></>);

vi.mock('../../../context/PackageContext', () => ({
    usePackageContext: () => ({
        packages: [
            { meta: { creator: 'shaper' }, categories: ['scene'], type: 'scene' },
            { meta: { creator: 'dnaddr' }, categories: ['look'], type: 'look' },
        ],
        availableTags: ['dress', 'hair'],
    }),
}));

const getInput = () => screen.getByPlaceholderText(/Search/i) as HTMLInputElement;
const removeButtons = () =>
    screen.queryAllByRole('button', { name: /remove/i }).map(b => b.getAttribute('aria-label'));

describe('SearchBar', () => {
    it('keeps a plain word as editable text, not a chip', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'red dress' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(input.value).toBe('red dress');
        expect(removeButtons()).toEqual([]);
    });

    it('does not chip a plain word even when it matches a known tag', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'dress' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(input.value).toBe('dress');
        expect(screen.queryByText('tag:dress')).not.toBeInTheDocument();
        expect(removeButtons()).toEqual([]);
    });

    it('chips a completed field token on Space', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        expect(screen.getByRole('button', { name: 'Remove filter shaper' })).toBeInTheDocument();
        expect(input.value).toBe('');
    });

    it('leaves free text in the box when a field token is chipped', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'red creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        expect(screen.getByRole('button', { name: 'Remove filter shaper' })).toBeInTheDocument();
        expect(input.value).toBe('red');
    });

    it('applies a value suggestion only when chosen', () => {
        render(<SearchBar />);
        const input = getInput();
        // Typing a bare word that matches a creator does not auto-apply on Enter…
        fireEvent.change(input, { target: { value: 'shap' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(screen.queryByRole('button', { name: 'Remove filter shaper' })).not.toBeInTheDocument();
        expect(input.value).toBe('shap');
        // …but clicking the suggestion promotes it to a chip.
        fireEvent.change(input, { target: { value: 'shap' } });
        fireEvent.click(screen.getByText('shaper'));
        expect(screen.getByRole('button', { name: 'Remove filter shaper' })).toBeInTheDocument();
    });

    it('completes a field prefix then its value from suggestions', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:dna' } });
        fireEvent.click(screen.getByText('dnaddr'));
        expect(screen.getByRole('button', { name: 'Remove filter dnaddr' })).toBeInTheDocument();
    });

    it('removes a chip via its remove button', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        fireEvent.click(screen.getByRole('button', { name: 'Remove filter shaper' }));
        expect(screen.queryByRole('button', { name: 'Remove filter shaper' })).not.toBeInTheDocument();
    });

    it('removes the last chip on Backspace when the box is empty', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        fireEvent.keyDown(input, { key: 'Backspace' });
        expect(screen.queryByRole('button', { name: 'Remove filter shaper' })).not.toBeInTheDocument();
    });
});
