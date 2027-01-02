import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { stubMemoryLocalStorage } from '../test/memoryStorage';
import { useLayoutSettings } from './useLayoutSettings';

const phone = vi.hoisted(() => ({ isPhone: false }));
vi.mock('./useIsPhone', () => ({ useIsPhone: () => phone.isPhone }));

describe('the view of a device', () => {
    beforeEach(() => { stubMemoryLocalStorage(); });
    afterEach(() => { vi.unstubAllGlobals(); });
    const viewOn = (isPhone: boolean) => { phone.isPhone = isPhone; return renderHook(() => useLayoutSettings()).result; };

    it('starts with the list on phones and the grid elsewhere', () => {
        expect(viewOn(true).current.viewMode).toBe('list');
        expect(viewOn(false).current.viewMode).toBe('grid');
    });

    it('does not take a saved default of an earlier version for a choice', () => {
        localStorage.setItem('layout_viewMode', 'grid');
        expect(viewOn(true).current.viewMode).toBe('list');
        localStorage.setItem('layout_viewMode', 'list');
        expect(viewOn(false).current.viewMode).toBe('list');
    });

    it('remembers what was chosen', () => {
        const layout = viewOn(true);
        act(() => layout.current.setViewMode('grid'));
        expect(layout.current.viewMode).toBe('grid');
        expect(viewOn(true).current.viewMode).toBe('grid');
    });
});
