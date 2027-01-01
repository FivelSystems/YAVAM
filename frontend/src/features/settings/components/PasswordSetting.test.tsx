import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '../../../context/ToastContext';
import { PasswordSetting } from './PasswordSetting';

const button = (name: string) => screen.getByRole('button', { name });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('PasswordSetting', () => {
    const app = { UpdatePassword: vi.fn().mockResolvedValue(undefined) };
    beforeEach(() => {
        vi.stubGlobal('go', { main: { App: app } });
        render(<ToastProvider><PasswordSetting hasPassword onChanged={vi.fn()} /></ToastProvider>);
    });
    afterEach(() => { vi.unstubAllGlobals(); });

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
