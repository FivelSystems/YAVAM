import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { KeybindProvider } from '../../../context/KeybindContext';
import { ToastProvider, useToasts } from '../../../context/ToastContext';
import { LayoutSettings } from '../../../hooks/useLayoutSettings';
import { BrowsingSection } from './BrowsingSection';

const filter = { itemsPerPage: 30, setItemsPerPage: vi.fn() };
vi.mock('../../../context/FilterContext', () => ({ useFilterContext: () => filter }));

const layout: LayoutSettings = { viewMode: 'grid', setViewMode: vi.fn(), gridSize: 200, setGridSize: vi.fn(), minimizeOnClose: false, setMinimizeOnClose: vi.fn() };

let toasts: ReturnType<typeof useToasts>;
const Notifier = () => {
    toasts = useToasts();
    return null;
};
const choose = (group: string, option: string) =>
    fireEvent.click([...screen.getByRole('group', { name: group }).children].find(({ textContent }) => textContent === option)!);

describe('BrowsingSection', () => {
    beforeEach(() => {
        localStorage.clear();
        render(<ToastProvider><KeybindProvider><Notifier /><BrowsingSection layout={layout} /></KeybindProvider></ToastProvider>);
    });

    it('limits how many notifications show at once', () => {
        choose('Notifications at once', '1');
        act(() => { toasts.addToast('first'); });
        act(() => { toasts.addToast('second'); });
        expect(toasts.toasts.map(({ message }) => message)).toEqual(['second']);
        expect(localStorage.getItem('maxToasts')).toBe('1');
    });

    it('offers the page size of an earlier version next to the usual ones', () => {
        const sizes = [...screen.getByRole('group', { name: 'Packages per page' }).children];
        expect(sizes.map(({ textContent }) => textContent)).toEqual(['25', '30', '50', '100', '200']);
        choose('Packages per page', '100');
        expect(filter.setItemsPerPage).toHaveBeenCalledWith(100);
    });
});
