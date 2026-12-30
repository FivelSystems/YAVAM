import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePrivacySettings } from './usePrivacySettings';

vi.mock('../context/KeybindContext', () => ({ useKeybindSubscription: () => {} }));

const stubDesktop = (getConfig: () => Promise<unknown>) => {
    const SetPrivacyOptions = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('go', { main: { App: { GetConfig: getConfig, SetPrivacyOptions } } });
    return SetPrivacyOptions;
};

describe('usePrivacySettings before the saved settings arrive', () => {
    beforeEach(() => { localStorage.clear(); });
    afterEach(() => { vi.unstubAllGlobals(); });

    it('hides images until the desktop app says privacy is off', async () => {
        let answer: (config: unknown) => void = () => {};
        const SetPrivacyOptions = stubDesktop(() => new Promise(resolve => { answer = resolve; }));
        const { result } = renderHook(() => usePrivacySettings());
        expect(result.current.censorThumbnails).toBe(true);

        await act(async () => { answer({ censorThumbnails: false }); });
        expect(result.current.censorThumbnails).toBe(false);
        expect(SetPrivacyOptions).not.toHaveBeenCalledWith(true, expect.anything(), expect.anything(), expect.anything());
    });

    it('keeps images hidden when the settings cannot be read', async () => {
        stubDesktop(() => Promise.reject(new Error('unavailable')));
        const { result } = renderHook(() => usePrivacySettings());
        await act(async () => {});
        expect(result.current.censorThumbnails).toBe(true);
    });

    it('starts from the choice this device remembers', () => {
        localStorage.setItem('privacy_censorThumbnails', 'false');
        stubDesktop(() => new Promise(() => {}));
        expect(renderHook(() => usePrivacySettings()).result.current.censorThumbnails).toBe(false);
    });

    it('starts with privacy off in browsers, which have no other source', () => {
        vi.stubGlobal('go', undefined);
        expect(renderHook(() => usePrivacySettings()).result.current.censorThumbnails).toBe(false);
    });
});
