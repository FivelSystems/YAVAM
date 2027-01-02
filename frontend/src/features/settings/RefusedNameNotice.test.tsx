import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { KeybindProvider } from '../../context/KeybindContext';
import { ScreenProvider, useScreenContext } from '../../context/ScreenContext';
import { ToastProvider } from '../../context/ToastContext';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';
import { ToastContainer } from '../layout/ToastContainer';
import { RefusedNameNotice } from './RefusedNameNotice';

const WAKE_MS = 1000;
const LONG_NAME = `living-room-computer.${'network.'.repeat(12)}example.net`;
const listeners = new Map<string, () => void>();
const app = {
    GetConfig: vi.fn(async () => ({})),
    GetRemoteAccessState: vi.fn(),
    AllowServerName: vi.fn(async () => { }),
    ForgetServerName: vi.fn(async () => { }),
    SettleServerNames: vi.fn(async () => { }),
};

const Where = () => {
    const { screen: shown, requestedSetting } = useScreenContext();
    return <output>{shown} {requestedSetting?.title}</output>;
};
const wait = (milliseconds = 0) => act(async () => { await vi.advanceTimersByTimeAsync(milliseconds); });
const refuse = async (...waiting: string[]) => {
    app.GetRemoteAccessState.mockResolvedValue({ names: { allowed: [], refused: waiting, waiting } });
    listeners.get('server:activity:changed')?.();
    await wait();
};
const button = (name: string) => screen.getByRole('button', { name });

describe('RefusedNameNotice', () => {
    beforeEach(async () => {
        vi.useFakeTimers();
        stubMemoryLocalStorage();
        vi.clearAllMocks();
        vi.stubGlobal('go', { main: { App: app } });
        vi.stubGlobal('runtime', { EventsOn: (name: string, listener: () => void) => { listeners.set(name, listener); } });
        await refuse();
        render(<ToastProvider><KeybindProvider><ScreenProvider><RefusedNameNotice /><ToastContainer /><Where /></ScreenProvider></KeybindProvider></ToastProvider>);
        await wait();
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('asks about one name, after a moment in which no click counts', async () => {
        await refuse('home');
        expect(screen.getByText('A device used an unknown name')).toBeInTheDocument();
        expect(button('Allow this name')).toBeDisabled();
        await wait(WAKE_MS);
        fireEvent.click(button('Allow this name'));
        await wait();
        expect(app.AllowServerName).toHaveBeenCalledWith('home');
        expect(screen.getByText('Name allowed')).toBeInTheDocument();
        fireEvent.click(button('Undo'));
        expect(app.ForgetServerName).toHaveBeenCalledWith('home');
    });

    it('stays until it is answered, and sleeps again when the names change', async () => {
        await refuse('home');
        await wait(60_000);
        await refuse('nas.lan', 'home');
        expect(screen.getByText('2 unknown names were refused')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
        expect(button('Ignore')).toBeDisabled();
        await wait(WAKE_MS);
        fireEvent.click(button('Ignore'));
        expect(app.SettleServerNames).toHaveBeenCalledWith(['nas.lan', 'home'], true);
    });

    it.each([
        ['several names', ['home', 'nas.lan'], 'Show names…'],
        ['a name too long to judge', [LONG_NAME], 'See the whole name…'],
    ])('leads to the settings for %s', async (_case, waiting, label) => {
        await refuse(...waiting);
        await wait(WAKE_MS);
        expect(screen.queryByRole('button', { name: 'Allow this name' })).toBeNull();
        fireEvent.click(button(label));
        expect(screen.getByRole('status')).toHaveTextContent('settings Refused names');
    });

    it('counts no further than what is listed', async () => {
        await refuse('a', 'b', 'c', 'd', 'e', 'f');
        expect(screen.getByText('More than 5 unknown names were refused')).toBeInTheDocument();
    });
});
