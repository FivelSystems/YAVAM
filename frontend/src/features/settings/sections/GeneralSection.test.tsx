import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider, useToasts } from '../../../context/ToastContext';
import { LayoutSettings } from '../../../hooks/useLayoutSettings';
import { GeneralSection } from './GeneralSection';

const layout: LayoutSettings = { viewMode: 'grid', setViewMode: vi.fn(), gridSize: 200, setGridSize: vi.fn(), minimizeOnClose: false, setMinimizeOnClose: vi.fn() };

let toasts: ReturnType<typeof useToasts>;
const Notifier = () => {
    toasts = useToasts();
    return null;
};
const choose = (group: string, option: string) =>
    fireEvent.click([...screen.getByRole('group', { name: group }).children].find(({ textContent }) => textContent === option)!);

describe('GeneralSection', () => {
    beforeEach(() => {
        localStorage.clear();
        render(<ToastProvider><Notifier /><GeneralSection layout={layout} /></ToastProvider>);
    });

    it('limits how many notifications show at once', () => {
        choose('Notifications at once', '1');
        act(() => { toasts.addToast('first'); });
        act(() => { toasts.addToast('second'); });
        expect(toasts.toasts.map(({ message }) => message)).toEqual(['second']);
        expect(localStorage.getItem('maxToasts')).toBe('1');
    });
});
