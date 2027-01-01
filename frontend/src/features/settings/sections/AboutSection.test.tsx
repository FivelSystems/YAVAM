import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AboutSection } from './AboutSection';

vi.mock('../../../services/api', () => ({
    fetchWithAuth: vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ version: '9.8.7' }) }),
}));
vi.mock('../../appearance/components/AppIcon', () => ({ AppIcon: () => null }));
vi.mock('../components/UpdatesSection', () => ({ UpdatesSection: () => <p>Updates</p> }));

afterEach(() => { vi.unstubAllGlobals(); });

it('shows other devices the version, without a way to update', async () => {
    render(<AboutSection onShowWhatsNew={vi.fn()} />);
    expect(await screen.findByText('YAVAM 9.8.7')).toBeInTheDocument();
    expect(screen.queryByText('Updates')).not.toBeInTheDocument();
});

it('offers updates on the computer itself', () => {
    vi.stubGlobal('go', {});
    render(<AboutSection onShowWhatsNew={vi.fn()} />);
    expect(screen.getByText('Updates')).toBeInTheDocument();
});
