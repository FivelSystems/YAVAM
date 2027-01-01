import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NoLibraryPage } from './NoLibraryPage';

const host = vi.hoisted(() => ({ isHost: vi.fn(() => true), ImportSettings: vi.fn(async () => undefined) }));
const open = vi.hoisted(() => vi.fn());
vi.mock('../../services/host', () => ({ isHost: host.isHost, hostApp: () => host }));
vi.mock('../library-manager/LibraryWindowContext', () => ({ useLibraryWindow: () => ({ open }) }));
vi.mock('../../context/ToastContext', () => ({ useToasts: () => ({ addToast: vi.fn() }) }));

describe('NoLibraryPage', () => {
    beforeEach(() => host.isHost.mockReturnValue(true));

    it('leads to adding a library, or to a backup', () => {
        render(<NoLibraryPage />);
        fireEvent.click(screen.getByRole('button', { name: 'Add a library…' }));
        expect(open).toHaveBeenCalledWith('add');

        fireEvent.click(screen.getByRole('button', { name: 'Restore a backup…' }));
        fireEvent.click(screen.getByRole('button', { name: 'Choose a file…' }));
        expect(host.ImportSettings).toHaveBeenCalledOnce();
    });

    it('offers nothing to press on other devices', () => {
        host.isHost.mockReturnValue(false);
        render(<NoLibraryPage />);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByText('Nothing is shared here yet')).toBeInTheDocument();
    });
});
