import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { reportConnection } from '../../services/connection';
import { DeviceNotices } from './DeviceNotices';

let isGuest = false;
const openLoginModal = vi.fn();
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ isGuest, openLoginModal }) }));

describe('DeviceNotices', () => {
    afterEach(() => { isGuest = false; act(() => reportConnection(true)); });

    it('says nothing to a signed-in device that is connected', () => {
        const { container } = render(<DeviceNotices />);
        expect(container.innerHTML).toBe('');
    });

    it('tells a guest so and offers to sign in', () => {
        isGuest = true;
        render(<DeviceNotices />);
        expect(screen.getByRole('status').textContent).toContain('guest');
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
        expect(openLoginModal).toHaveBeenCalledExactlyOnceWith();
    });

    it('says that the connection is lost until it is back', () => {
        render(<DeviceNotices />);
        act(() => reportConnection(false));
        expect(screen.getByRole('alert').textContent).toContain('No connection');
        act(() => reportConnection(true));
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
