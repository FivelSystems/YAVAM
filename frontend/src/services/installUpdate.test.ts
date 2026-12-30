import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installUpdateAndRestart, TOAST_VISIBLE_BEFORE_RESTART_MS } from './installUpdate';

const DOWNLOAD_URL = 'https://example.com/yavam.exe';

describe('installUpdateAndRestart', () => {
    const addToast = vi.fn();
    const app = { ApplyUpdate: vi.fn(), RestartApp: vi.fn() };

    const run = async () => {
        const result = installUpdateAndRestart(app, DOWNLOAD_URL, addToast);
        await vi.advanceTimersByTimeAsync(TOAST_VISIBLE_BEFORE_RESTART_MS);
        return result;
    };

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        app.ApplyUpdate.mockReset().mockResolvedValue(undefined);
        app.RestartApp.mockReset().mockResolvedValue(undefined);
        addToast.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('installs the update and then restarts', async () => {
        expect(await run()).toBe(true);
        expect(app.ApplyUpdate).toHaveBeenCalledWith(DOWNLOAD_URL);
        expect(app.RestartApp).toHaveBeenCalledOnce();
    });

    it('does not restart when the update could not be installed', async () => {
        app.ApplyUpdate.mockRejectedValue('server answered 404 Not Found');
        expect(await run()).toBe(false);
        expect(app.RestartApp).not.toHaveBeenCalled();
        expect(addToast).toHaveBeenCalledWith(expect.stringContaining('404'), 'error');
    });

    it('tells the user to reopen the app when it cannot restart itself', async () => {
        app.RestartApp.mockRejectedValue('Access is denied.');
        expect(await run()).toBe(false);
        expect(addToast).toHaveBeenLastCalledWith(expect.stringContaining('open it again'), 'error');
    });
});
