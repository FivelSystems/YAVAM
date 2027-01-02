import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { reportConnection, useIsReachable } from '../../services/connection';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';
import { AuthProvider, useAuth } from './AuthContext';

const AuthProbe = () => {
    const { isAuthenticated, isGuest, isLoginModalOpen, openLoginModal } = useAuth();
    const isReachable = useIsReachable();
    return <button onClick={() => openLoginModal()}>{[isAuthenticated && 'signed in', isGuest && 'guest', isLoginModalOpen && 'asked', !isReachable && 'lost'].filter(Boolean).join(', ')}</button>;
};
const shown = () => screen.getByRole('button').textContent;
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('a device that loses the connection', () => {
    let store: Map<string, string>;
    let answer: () => Promise<unknown>;

    beforeEach(() => {
        store = stubMemoryLocalStorage();
        vi.useFakeTimers();
        answer = async () => ({ ok: true, status: 200, json: async () => ({ publicAccess: true }) });
        vi.stubGlobal('fetch', vi.fn(() => answer()));
    });
    afterEach(() => {
        act(() => reportConnection(true));
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it.each([
        ['a guest', null, 'guest'],
        ['a signed-in device', 'token', 'signed in'],
    ])('keeps %s where it is and notices when the connection is back', async (_, token, state) => {
        if (token) store.set('yavam_auth_token', token);
        render(<AuthProvider><AuthProbe /></AuthProvider>);
        await pass(0);
        expect(shown()).toBe(state);

        const working = answer;
        answer = async () => { throw new TypeError('Failed to fetch'); };
        await pass(15_000);
        expect(shown()).toBe(`${state}, lost`);

        answer = async () => ({ ok: false, status: 502, headers: new Headers() });
        await pass(3_000);
        expect(shown()).toBe(`${state}, lost`);

        answer = working;
        await pass(3_000);
        expect(shown()).toBe(state);
    });

    it('leaves the sign-in window of a guest open', async () => {
        render(<AuthProvider><AuthProbe /></AuthProvider>);
        await pass(0);
        fireEvent.click(screen.getByRole('button'));
        await pass(45_000);
        expect(shown()).toBe('guest, asked');
    });
});
