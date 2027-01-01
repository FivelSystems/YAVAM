import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CloseAppDialog } from './CloseAppDialog';

const install = (sessions: unknown[] = []) => {
    const app = {
        ListSessions: vi.fn().mockResolvedValue(sessions), SetCanAskBeforeClosing: vi.fn(), HideToTray: vi.fn(), QuitApp: vi.fn(),
    };
    vi.stubGlobal('go', { main: { App: app } });
    return app;
};
let requestClose: () => void;
const askToClose = () => act(async () => { requestClose(); });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('CloseAppDialog', () => {
    beforeEach(() => { vi.stubGlobal('runtime', { EventsOn: (_: string, listener: () => void) => { requestClose = listener; } }); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('names who is connected, and closes only when told to', async () => {
        const app = install(['Tablet', 'Laptop'].map(deviceName => ({ id: deviceName, deviceName, lastSeenAt: new Date().toISOString(), isSystem: false })));
        render(<CloseAppDialog />);
        await askToClose();
        expect(screen.getByText(/Tablet and Laptop are connected/)).toBeInTheDocument();
        expect(app.QuitApp).not.toHaveBeenCalled();
        press('Close YAVAM');
        expect(app.QuitApp).toHaveBeenCalled();
    });

    it('can keep running in the background', async () => {
        const app = install();
        render(<CloseAppDialog />);
        await askToClose();
        expect(screen.getByText(/no device is connected right now/)).toBeInTheDocument();
        press('Keep running in the background');
        expect(app.HideToTray).toHaveBeenCalled();
        expect(app.QuitApp).not.toHaveBeenCalled();
    });

    it('leaves the question to Windows once it is gone', () => {
        const app = install();
        const { unmount } = render(<CloseAppDialog />);
        expect(app.SetCanAskBeforeClosing).toHaveBeenLastCalledWith(true);
        unmount();
        expect(app.SetCanAskBeforeClosing).toHaveBeenLastCalledWith(false);
    });
});
