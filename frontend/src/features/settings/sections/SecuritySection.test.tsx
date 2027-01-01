import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '../../../context/ToastContext';
import { SecuritySection } from './SecuritySection';

const installApp = () => {
    const app = {
        GetThumbnailCacheSize: vi.fn().mockResolvedValue(2048),
        ClearThumbnailCache: vi.fn().mockResolvedValue(undefined),
        UpdatePassword: vi.fn().mockResolvedValue(undefined),
        ImportSettings: vi.fn().mockResolvedValue(undefined),
        ClearAppData: vi.fn().mockResolvedValue(undefined),
        RestartApp: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('go', { main: { App: app } });
    return app;
};

const button = (name: string) => screen.getByRole('button', { name });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('SecuritySection', () => {
    let app: ReturnType<typeof installApp>;
    beforeEach(() => {
        app = installApp();
        render(<ToastProvider><SecuritySection /></ToastProvider>);
    });
    afterEach(() => { vi.unstubAllGlobals(); });

    describe('password', () => {
        const fill = (password: string, repeated = password) => {
            fireEvent.click(button('Change…'));
            type('New password', password);
            type('Repeat the password', repeated);
        };

        it.each([
            ['short', 'The password must be at least 8 characters long.'],
            ['admin', 'Choose a password other than the default one.'],
        ])('refuses %s', (password, reason) => {
            fill(password);
            expect(screen.getByText(reason)).toBeInTheDocument();
            expect(button('Change password')).toBeDisabled();
        });

        it('refuses two different passwords', () => {
            fill('long enough pw', 'long enough pq');
            expect(screen.getByText('The passwords are different.')).toBeInTheDocument();
            expect(button('Change password')).toBeDisabled();
        });

        it('shows a refusal as the backend words it', async () => {
            app.UpdatePassword.mockRejectedValue('Choose a password other than the default one.');
            fill('long enough pw');
            fireEvent.click(button('Change password'));
            await waitFor(() => expect(screen.getByText('Choose a password other than the default one.')).toBeInTheDocument());
            expect(app.UpdatePassword).toHaveBeenCalledWith('long enough pw');
        });
    });

    it('erases everything only after the word was typed', async () => {
        fireEvent.click(button('Reset…'));
        expect(button('Erase and restart')).toBeDisabled();
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Reset' } });
        fireEvent.click(button('Erase and restart'));
        await waitFor(() => expect(app.RestartApp).toHaveBeenCalled());
        expect(app.ClearAppData.mock.invocationCallOrder[0]).toBeLessThan(app.RestartApp.mock.invocationCallOrder[0]);
    });

    it('says so when the reset could not start', async () => {
        app.RestartApp.mockRejectedValue('no permission');
        fireEvent.click(button('Reset…'));
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'reset' } });
        fireEvent.click(button('Erase and restart'));
        expect(await screen.findByText('Nothing was erased: no permission')).toBeInTheDocument();
    });

    it('asks before a backup replaces anything', async () => {
        fireEvent.click(button('Restore…'));
        expect(app.ImportSettings).not.toHaveBeenCalled();
        fireEvent.click(button('Choose a file…'));
        await waitFor(() => expect(app.ImportSettings).toHaveBeenCalled());
    });
});
