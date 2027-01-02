import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ServerProvider } from '../../../context/ServerContext';
import { ToastProvider } from '../../../context/ToastContext';
import { stubMemoryLocalStorage } from '../../../test/memoryStorage';
import { PrivacySettings } from '../../../hooks/usePrivacySettings';
import { WebServerSection } from './WebServerSection';

const PAIRING_TTL_SECONDS = 120;
const PAIRING_CODE = 'ABCD-2345';

const remoteState = (overrides: Record<string, unknown> = {}) => ({
    hasCustomPassword: true,
    allowRemotePasswordLogin: false,
    serverBindAddress: 'all',
    names: { allowed: [] as string[], refused: [] as string[], waiting: [] as string[] },
    pairing: { active: false, expiresAt: '' },
    ...overrides,
});

const listeners: Record<string, ((data: unknown) => void)[]> = {};
const events = new Proxy({} as Record<string, (data: unknown) => void>, { get: (_, name: string) => (data: unknown) => listeners[name]?.forEach(listener => listener(data)) });

const installApp = (state = remoteState(), isRunning = true) => {
    const done = () => vi.fn().mockResolvedValue(undefined);
    const app = {
        GetConfig: vi.fn().mockResolvedValue({ serverEnabled: false, serverPort: '18888', publicAccess: false }),
        GetLocalIP: vi.fn().mockResolvedValue('192.168.1.20'),
        IsServerRunning: vi.fn().mockResolvedValue(isRunning),
        StartServer: done(), StopServer: done(), SetServerPort: done(), SetServerEnabled: done(), SetPublicAccess: done(),
        ListSessions: vi.fn().mockResolvedValue([]),
        RevokeSession: done(),
        GetServerActivity: vi.fn().mockResolvedValue([]),
        GetRemoteAccessState: vi.fn().mockResolvedValue(state),
        CreatePairingCode: vi.fn(),
        SetAllowRemotePasswordLogin: done(),
        SetServerBindAddress: done(),
        AllowServerName: done(), ForgetServerName: done(), SettleServerNames: done(),
    };
    vi.stubGlobal('go', { main: { App: app } });
    vi.stubGlobal('runtime', { EventsOn: (name: string, listener: (data: unknown) => void) => { (listeners[name] ??= []).push(listener); } });
    return app;
};

const settle = (milliseconds = 0) => act(async () => { await vi.advanceTimersByTimeAsync(milliseconds); });
const open = async (privacy = {}) => {
    render(<ToastProvider><ServerProvider><WebServerSection privacy={privacy as PrivacySettings} /></ServerProvider></ToastProvider>);
    await settle();
};
const press = async (name: string | RegExp) => {
    fireEvent.click(screen.getByRole('button', { name }));
    await settle();
};
const toggle = async (name: string) => {
    fireEvent.click(screen.getByRole('switch', { name }));
    await settle();
};

describe('WebServerSection', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
        Object.keys(listeners).forEach(name => delete listeners[name]);
    });

    describe('other names', () => {
        const names = (allowed: string[], refused: string[] = [], waiting: string[] = []) => remoteState({ names: { allowed, refused, waiting } });

        it('lists refused names as soon as a device used them, and answers the notification about them', async () => {
            const app = installApp();
            await open();
            expect(screen.queryByText(/refused because/)).toBeNull();

            app.GetRemoteAccessState.mockResolvedValue(names([], ['home', 'nas.lan'], ['home']));
            await act(async () => events['server:activity:changed'](undefined));
            expect(screen.getByRole('list', { name: 'Refused names' })).toHaveTextContent('home');
            expect(app.SettleServerNames).toHaveBeenCalledWith(['home'], false);

            app.GetRemoteAccessState.mockResolvedValue(names(['home'], ['nas.lan']));
            await press('Allow home');
            expect(app.AllowServerName).toHaveBeenCalledWith('home');
            await act(async () => events['server:names:changed'](undefined));
            expect(screen.getByRole('list', { name: 'Allowed names' })).toHaveTextContent('home');

            await press('Remove home');
            expect(app.ForgetServerName).toHaveBeenCalledWith('home');
        });

        it('shows what a pasted address becomes, and keeps a typed name that was not accepted', async () => {
            const app = installApp();
            app.AllowServerName.mockRejectedValue(new Error('This name is already on the list.'));
            await open();
            const field = screen.getByRole('textbox', { name: 'Another name for this computer' });
            fireEvent.change(field, { target: { value: 'http://Desk.Example:18888/' } });
            expect(screen.getByText(/^Adds/)).toHaveTextContent('Adds desk.example');
            await press('Add');
            expect(screen.getByText('This name is already on the list.')).toBeInTheDocument();
            expect(field).toHaveValue('http://Desk.Example:18888/');
        });
    });

    describe('pairing', () => {
        const installPairing = (isActive = true) => {
            const expiresAt = new Date(Date.now() + PAIRING_TTL_SECONDS * 1000).toISOString();
            const app = installApp(remoteState({ pairing: { active: isActive, expiresAt } }));
            app.CreatePairingCode.mockResolvedValue({ code: PAIRING_CODE, expiresAt });
            return app;
        };

        it('counts down a code and removes it at expiry', async () => {
            installPairing();
            await open();
            await press('Pair a device…');

            expect(screen.getByLabelText('Pairing code')).toHaveTextContent(PAIRING_CODE);
            expect(screen.getByText('Expires in 2:00')).toBeInTheDocument();
            expect(screen.getByText(/anyone on your network who enters this code/i)).toBeInTheDocument();

            await settle(30_000);
            expect(screen.getByText('Expires in 1:30')).toBeInTheDocument();

            await settle(PAIRING_TTL_SECONDS * 1000);
            expect(screen.queryByText(PAIRING_CODE)).not.toBeInTheDocument();
            expect(screen.getByText(/the code expired/i)).toBeInTheDocument();
        });

        it('hides the code once it was used', async () => {
            installPairing(false);
            await open();
            await press('Pair a device…');
            expect(screen.getByLabelText('Pairing code')).toBeInTheDocument();

            await settle(2500);
            expect(screen.queryByLabelText('Pairing code')).not.toBeInTheDocument();
            expect(screen.getByText(/the code was used/i)).toBeInTheDocument();
        });

        it('never stores the code', async () => {
            installPairing();
            const store = stubMemoryLocalStorage();
            await open();
            await press('Pair a device…');
            expect(screen.getByLabelText('Pairing code')).toBeInTheDocument();
            expect([...store.keys(), ...store.values()].join(' ')).not.toContain(PAIRING_CODE);
        });

        it('asks for a password first', async () => {
            installApp(remoteState({ hasCustomPassword: false }));
            await open();
            expect(screen.queryByRole('button', { name: 'Pair a device…' })).not.toBeInTheDocument();
            expect(screen.getByText(/set a password first/i)).toBeInTheDocument();
        });
    });

    it('keeps password sign-in off by default, warns about it, and turns it on', async () => {
        const app = installApp();
        await open();
        expect(screen.getByText(/sent unencrypted over your network/i)).toBeInTheDocument();
        expect(screen.getByRole('switch', { name: 'Allow the password on other devices' })).not.toBeChecked();

        await toggle('Allow the password on other devices');
        expect(app.SetAllowRemotePasswordLogin).toHaveBeenCalledWith(true);
    });

    it('listens on one address, and shows a refusal as the backend words it', async () => {
        const app = installApp();
        const refusal = 'address 10.9.9.9 is not an address of this computer';
        app.SetServerBindAddress.mockRejectedValue(new Error(refusal));
        await open();

        await press('One address');
        expect(app.SetServerBindAddress).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Address of this computer'), { target: { value: '10.9.9.9' } });
        await press('Use it');

        expect(app.SetServerBindAddress).toHaveBeenCalledWith('10.9.9.9');
        expect(screen.getByRole('alert')).toHaveTextContent(refusal);
        expect(screen.getByLabelText('Address of this computer')).toHaveValue('10.9.9.9');
    });

    it('applies the other reaches at once', async () => {
        const app = installApp();
        await open();
        await press('This computer');
        expect(app.SetServerBindAddress).toHaveBeenCalledWith('loopback');
    });

    it('lists other devices by their flag, not their name, and disconnects one', async () => {
        const app = installApp();
        app.ListSessions.mockResolvedValue([
            { id: 'lookalike', deviceName: 'Local System', lastSeenAt: '2026-01-01T11:59:50Z', isSystem: false },
            { id: 'internal', deviceName: 'Internal', lastSeenAt: '2026-01-01T11:59:50Z', isSystem: true },
        ]);
        await open();
        expect(screen.queryByText('Internal')).not.toBeInTheDocument();
        expect(screen.getByText('Active now')).toBeInTheDocument();

        await press('Disconnect Local System');
        expect(app.RevokeSession).not.toHaveBeenCalled();
        await press('Disconnect');
        expect(app.RevokeSession).toHaveBeenCalledWith('lookalike');
    });

    it('starts and stops, and shows the address only while on', async () => {
        const app = installApp(remoteState(), false);
        await open();
        expect(screen.queryByText('http://192.168.1.20:18888')).not.toBeInTheDocument();

        expect(screen.queryByText('Devices')).not.toBeInTheDocument();
        expect(screen.getByText('Who can get in')).toBeInTheDocument();
        await toggle('Run the web server');
        expect(app.StartServer).toHaveBeenCalled();
        expect(screen.getByText('http://192.168.1.20:18888')).toBeInTheDocument();

        await toggle('Run the web server');
        expect(app.StopServer).toHaveBeenCalled();
    });

    it('asks before stopping it while a device is connected', async () => {
        const app = installApp();
        app.ListSessions.mockResolvedValue([
            { id: 'a', deviceName: 'Tablet', lastSeenAt: '2026-01-01T11:59:50Z', isSystem: false },
            { id: 'b', deviceName: 'Old laptop', lastSeenAt: '2025-12-20T10:00:00Z', isSystem: false },
        ]);
        await open();
        await toggle('Run the web server');
        expect(screen.getByText(/^Tablet is connected right now/)).toBeInTheDocument();
        expect(app.StopServer).not.toHaveBeenCalled();

        await press('Stop the server');
        expect(app.StopServer).toHaveBeenCalled();
    });

    it('saves a valid port, and refuses anything else', async () => {
        const app = installApp(remoteState(), false);
        await open();
        await press('Advanced');
        const port = screen.getByLabelText('Port');

        fireEvent.change(port, { target: { value: '70000' } });
        expect(screen.getByText('Enter a number from 1 to 65535.')).toBeInTheDocument();
        fireEvent.blur(port);
        await settle();
        expect(app.SetServerPort).not.toHaveBeenCalled();
        expect(port).toHaveValue(18888);

        fireEvent.change(port, { target: { value: '19000' } });
        fireEvent.blur(port);
        await settle();
        expect(app.SetServerPort).toHaveBeenCalledWith('19000');
    });

    describe('activity', () => {
        const entry = (overrides: Record<string, unknown>) => ({ at: '2026-01-01T11:00:00Z', kind: 'signed-in', device: 'Phone', address: '192.0.2.9', times: 1, ...overrides });

        it('says what happened in plain words, and follows along', async () => {
            const app = installApp();
            app.GetServerActivity.mockResolvedValue([
                entry({ kind: 'wrong-password', device: 'Laptop', times: 3 }),
                entry({ kind: 'deleted', package: 'A.B.1' }),
                entry({ kind: 'disabled', package: 'A.B.1', times: 12 }),
            ]);
            await open();
            const lines = () => screen.getAllByRole('listitem').map(({ textContent }) => textContent);
            expect(lines()).toEqual([
                expect.stringContaining('Wrong password from Laptop at 192.0.2.9 (3 times)'),
                expect.stringContaining('Phone deleted A.B.1'),
                expect.stringMatching(/Phone disabled 12 packages$/),
            ]);

            app.GetServerActivity.mockResolvedValue([entry({ device: 'Tablet' })]);
            act(() => events['server:activity:changed'](undefined));
            await settle();
            expect(lines()).toEqual([expect.stringContaining('Tablet at 192.0.2.9 signed in')]);
        });

        it('hides package names in privacy mode', async () => {
            installApp().GetServerActivity.mockResolvedValue([entry({ kind: 'deleted', package: 'A.B.1' })]);
            await open({ hidePackageNames: true });
            expect(screen.queryByText('A.B.1')).not.toBeInTheDocument();
            expect(screen.getByText('Hidden name')).toBeInTheDocument();
        });

        it('stays readable while the server is off, and starts short', async () => {
            installApp(remoteState(), false).GetServerActivity.mockResolvedValue(Array.from({ length: 9 }, (_, index) => entry({ address: String(index) })));
            await open();
            expect(screen.getAllByRole('listitem')).toHaveLength(6);
            await press('Show all 9');
            expect(screen.getAllByRole('listitem')).toHaveLength(9);
        });

        it('explains itself while empty', async () => {
            installApp();
            await open();
            expect(screen.getByText('Nothing yet')).toBeInTheDocument();
        });
    });
});
