import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataSection } from './DataSection';

const addToast = vi.fn();
vi.mock('../../../context/ToastContext', () => ({ useToasts: () => ({ addToast }) }));

const installApp = () => {
    const app = {
        GetThumbnailCacheSize: vi.fn().mockResolvedValue(2048),
        ClearThumbnailCache: vi.fn().mockResolvedValue(undefined),
        ImportSettings: vi.fn().mockResolvedValue(undefined),
        ClearAppData: vi.fn().mockResolvedValue(undefined),
        RestartApp: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('go', { main: { App: app } });
    return app;
};

const button = (name: string) => screen.getByRole('button', { name });

describe('DataSection', () => {
    let app: ReturnType<typeof installApp>;
    beforeEach(() => {
        app = installApp();
        render(<DataSection />);
    });
    afterEach(() => { vi.unstubAllGlobals(); });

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

    it('says how much clearing the saved images freed', async () => {
        await waitFor(() => expect(button('Clear')).toBeEnabled());
        fireEvent.click(button('Clear'));
        await waitFor(() => expect(addToast).toHaveBeenCalledWith(expect.stringMatching(/cleared\. 2(\.0)? KB freed/), 'success'));
    });

    it('says so when saved images are left', async () => {
        app.ClearThumbnailCache.mockRejectedValue('1 saved images could not be removed');
        await waitFor(() => expect(button('Clear')).toBeEnabled());
        fireEvent.click(button('Clear'));
        await waitFor(() => expect(addToast).toHaveBeenCalledWith(expect.stringContaining('Not every saved image was cleared'), 'error'));
    });

    it('asks before a backup replaces anything', async () => {
        fireEvent.click(button('Restore…'));
        expect(app.ImportSettings).not.toHaveBeenCalled();
        fireEvent.click(button('Choose a file…'));
        await waitFor(() => expect(app.ImportSettings).toHaveBeenCalled());
    });

    it('covers the page while a backup is picked and restored', async () => {
        let finish = () => {};
        app.ImportSettings.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
        fireEvent.click(button('Restore…'));
        fireEvent.click(button('Choose a file…'));
        expect(screen.getByTestId('native-window-shield')).toBeInTheDocument();
        expect(button('Cancel')).toBeDisabled();
        finish();
        await waitFor(() => expect(screen.queryByTestId('native-window-shield')).toBeNull());
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });
});
