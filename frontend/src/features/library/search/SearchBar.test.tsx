import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SearchBar } from './SearchBar';

vi.mock('../../../context/KeybindContext', () => ({ useKeybindSubscription: () => {} }));

// Back the filter context with a real hook so setSearchQuery re-renders the bar.
vi.mock('../../../context/FilterContext', async () => {
    const React = await import('react');
    return {
        useFilterContext: () => {
            const [searchQuery, setSearchQuery] = React.useState('');
            const inputRef = React.useRef<HTMLInputElement>(null);
            return { searchQuery, setSearchQuery, inputRef, filteredPkgs: [] };
        },
    };
});

vi.mock('../../../context/PackageContext', () => ({
    usePackageContext: () => ({
        packages: [
            { meta: { creator: 'shaper' }, categories: ['scene'], type: 'scene' },
            { meta: { creator: 'dnaddr' }, categories: ['look'], type: 'look' },
            { meta: { creator: 'Long Name' }, categories: ['look'], type: 'look' },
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
        expect(screen.queryByRole('button', { name: 'Remove tag:dress' })).not.toBeInTheDocument();
        expect(removeButtons()).toEqual([]);
    });

    it('chips a completed field token on Space', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        expect(screen.getByRole('button', { name: 'Remove creator:shaper' })).toBeInTheDocument();
        expect(input.value).toBe('');
    });

    it('leaves free text in the box when a field token is chipped', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'red creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        expect(screen.getByRole('button', { name: 'Remove creator:shaper' })).toBeInTheDocument();
        expect(input.value).toBe('red');
    });

    it('applies a value suggestion only when chosen', () => {
        render(<SearchBar />);
        const input = getInput();
        // Typing a bare word that matches a creator does not auto-apply on Enter…
        fireEvent.change(input, { target: { value: 'shap' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(screen.queryByRole('button', { name: 'Remove creator:shaper' })).not.toBeInTheDocument();
        expect(input.value).toBe('shap');
        // …but clicking the suggestion promotes it to a chip.
        fireEvent.change(input, { target: { value: 'shape' } });
        fireEvent.click(screen.getByText('shaper'));
        expect(screen.getByRole('button', { name: 'Remove creator:shaper' })).toBeInTheDocument();
    });

    it('completes a field prefix then its value from suggestions', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:dna' } });
        fireEvent.click(screen.getByText('dnaddr'));
        expect(screen.getByRole('button', { name: 'Remove creator:dnaddr' })).toBeInTheDocument();
    });

    it.each([['Enter'], [' ']])('completes half a value with the key "%s"', key => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'red status:tak' } });
        fireEvent.keyDown(input, { key });
        expect(removeButtons()).toEqual(['Remove status:taken-down']);
        expect(input.value).toBe('red');
    });

    it('finds a filter by the name it has in the panel', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'red taken down' } });
        fireEvent.click(screen.getByText('taken-down'));
        expect(removeButtons()).toEqual(['Remove status:taken-down']);
        expect(input.value).toBe('red');
    });

    it('takes a name with a space, with or without typing the quotes', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:Long' } });
        fireEvent.keyDown(input, { key: ' ' });
        expect(input.value).toBe('creator:"Long ');
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(removeButtons()).toEqual(['Remove creator:Long Name']);
        fireEvent.change(input, { target: { value: '-creator:"Long Name"' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(removeButtons()).toContain('Remove -creator:Long Name');
    });

    it('removes a chip via its remove button', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        fireEvent.click(screen.getByRole('button', { name: /remove creator:shaper/i }));
        expect(screen.queryByRole('button', { name: 'Remove creator:shaper' })).not.toBeInTheDocument();
    });

    it('switches a term between only these and not these', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        fireEvent.click(screen.getByRole('button', { name: 'Only creator shaper. Press to switch' }));
        expect(screen.getByRole('button', { name: 'Remove -creator:shaper' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Without creator shaper. Press to switch' }));
        expect(screen.getByRole('button', { name: 'Remove creator:shaper' })).toBeInTheDocument();
    });

    it('removes the last chip on Backspace when the box is empty', () => {
        render(<SearchBar />);
        const input = getInput();
        fireEvent.change(input, { target: { value: 'creator:shaper' } });
        fireEvent.keyDown(input, { key: ' ' });
        fireEvent.keyDown(input, { key: 'Backspace' });
        expect(screen.queryByRole('button', { name: 'Remove creator:shaper' })).not.toBeInTheDocument();
    });
});
