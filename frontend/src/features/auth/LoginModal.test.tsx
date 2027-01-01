import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LoginModal from './LoginModal';
import { stubMemoryLocalStorage } from '../../test/memoryStorage';
import type { AuthStatus } from '../../services/auth';

function jsonResponse(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
    return {
        ok: status >= 200 && status < 300,
        status,
        statusText: 'status',
        headers: new Headers(headers),
        json: async () => body,
    } as Response;
}

function mockServer(status: AuthStatus, pairResponse?: Response) {
    vi.mocked(globalThis.fetch).mockImplementation(async (input) => {
        const url = String(input);
        if (url === '/api/auth/status') return jsonResponse(200, status);
        if (url === '/api/auth/pair' && pairResponse) return pairResponse;
        throw new Error(`unexpected request to ${url}`);
    });
}

function renderModal() {
    const onClose = vi.fn();
    render(
        <MemoryRouter>
            <LoginModal isOpen force onClose={onClose} />
        </MemoryRouter>
    );
    return onClose;
}

const OPEN: AuthStatus = { setupRequired: false, passwordLoginAllowed: true, pairingAvailable: true };

const CODE = 'Code shown on your computer';

describe('LoginModal', () => {
    beforeEach(() => {
        stubMemoryLocalStorage();
        globalThis.fetch = vi.fn();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('asks for the pairing code first, and for the password once that is picked', async () => {
        mockServer(OPEN);
        renderModal();

        expect(await screen.findByLabelText(CODE)).toBeInTheDocument();
        expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
        expect(screen.getByText(/Settings, Web server/)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Password' }));

        expect(screen.getByLabelText('Password')).toBeInTheDocument();
        expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
    });

    it('offers no password unless password sign-in is allowed', async () => {
        mockServer({ ...OPEN, passwordLoginAllowed: false });
        renderModal();

        await screen.findByLabelText(CODE);
        expect(screen.queryByRole('button', { name: 'Password' })).not.toBeInTheDocument();
    });

    describe('password-unavailable hint', () => {
        const HINT = /password sign-in is turned off for other devices/i;

        it('explains why when password sign-in is not allowed', async () => {
            mockServer({ ...OPEN, passwordLoginAllowed: false });
            renderModal();

            expect(await screen.findByText(HINT)).toBeInTheDocument();
        });

        it('is hidden when password sign-in is allowed', async () => {
            mockServer(OPEN);
            renderModal();

            await screen.findByLabelText(CODE);
            expect(screen.queryByText(HINT)).not.toBeInTheDocument();
        });

        it('is hidden on the setup-required screen', async () => {
            mockServer({ setupRequired: true, passwordLoginAllowed: false, pairingAvailable: false });
            renderModal();

            await screen.findByText(/setup required/i);
            expect(screen.queryByText(HINT)).not.toBeInTheDocument();
        });

        it('includes the current port in the localhost suggestion', async () => {
            vi.stubGlobal('location', { ...window.location, port: '8765' });
            mockServer({ ...OPEN, passwordLoginAllowed: false });
            renderModal();

            expect(await screen.findByText(/http:\/\/localhost:8765/)).toBeInTheDocument();
        });

        it('omits the localhost suggestion when there is no port', async () => {
            vi.stubGlobal('location', { ...window.location, port: '' });
            mockServer({ ...OPEN, passwordLoginAllowed: false });
            renderModal();

            expect(await screen.findByText(HINT)).toBeInTheDocument();
            expect(screen.queryByText(/localhost/)).not.toBeInTheDocument();
        });
    });

    it('shows a static setup-required screen with no form', async () => {
        mockServer({ setupRequired: true, passwordLoginAllowed: false, pairingAvailable: false });
        renderModal();

        expect(await screen.findByText(/must be set on the computer that runs YAVAM first/i)).toBeInTheDocument();
        expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
        expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
        expect(document.querySelector('form')).toBeNull();
    });

    it('does not poll the status endpoint', async () => {
        mockServer({ setupRequired: true, passwordLoginAllowed: false, pairingAvailable: false });
        renderModal();

        await screen.findByText(/setup required/i);
        await new Promise(resolve => setTimeout(resolve, 100));

        expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it('formats the typed code and keeps submit disabled until complete', async () => {
        mockServer(OPEN);
        renderModal();

        const input = await screen.findByLabelText(CODE);
        fireEvent.change(input, { target: { value: 'abcd23' } });
        expect(input).toHaveValue('ABCD-23');
        expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();

        fireEvent.change(input, { target: { value: 'abcd2345' } });
        expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    });

    it('shows a calm retry message and countdown on 429', async () => {
        mockServer(OPEN, jsonResponse(429, {}, { 'Retry-After': '12' }));
        renderModal();

        fireEvent.change(await screen.findByLabelText(CODE), { target: { value: 'ABCD2345' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

        expect(await screen.findByText(/too many attempts/i)).toBeInTheDocument();
        await waitFor(() => expect(screen.getAllByText(/try again in 1[012]s/i).length).toBeGreaterThan(0));
        expect(screen.getByLabelText(CODE)).toBeDisabled();
    });

    it('shows the specific message for a rejected code', async () => {
        mockServer(OPEN, jsonResponse(401, { success: false, message: 'Invalid or expired code' }));
        renderModal();

        fireEvent.change(await screen.findByLabelText(CODE), { target: { value: 'ABCD2345' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

        expect(await screen.findByText(/incorrect or has expired/i)).toBeInTheDocument();
    });

    it('closes with the token after a successful pairing', async () => {
        mockServer(OPEN, jsonResponse(200, { success: true, token: 'tok' }));
        const onClose = renderModal();

        fireEvent.change(await screen.findByLabelText(CODE), { target: { value: 'ABCD2345' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

        await waitFor(() => expect(onClose).toHaveBeenCalledWith('tok'));
    });
});
