import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-ignore -- Vite turns `?raw` into the file's text.
import builtIcon from '../../../../build/appicon.svg?raw';
import { appIconSvg, showAppIcon } from './appIcon';
import { BUILT_IN_THEMES, DEFAULT_THEME } from './themes';

describe('app icon', () => {
    afterEach(() => { delete (window as any).go; });

    it('matches the icon built into the app, so it does not change at launch', () => {
        expect(builtIcon.replaceAll('\r\n', '\n')).toBe(appIconSvg(DEFAULT_THEME));
    });

    it('differs for every theme', () => {
        expect(new Set(BUILT_IN_THEMES.map(appIconSvg)).size).toBe(BUILT_IN_THEMES.length);
    });

    it('changes the browser tab, and leaves the window alone in a browser', async () => {
        document.head.innerHTML = '<link rel="icon" type="image/png" href="/favicon.png">';
        await showAppIcon(DEFAULT_THEME);
        expect(document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href).toContain('data:image/svg+xml');
    });

    it('sends the desktop window one picture per size', async () => {
        const setAppIcon = vi.fn().mockResolvedValue(undefined);
        (window as any).go = { main: { App: { SetAppIcon: setAppIcon } } };
        vi.stubGlobal('Image', class { src = ''; decode = () => Promise.resolve(); });
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as any);
        vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AAAA');
        await showAppIcon(DEFAULT_THEME);
        expect(setAppIcon).toHaveBeenCalledWith(Array(8).fill('AAAA'));
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });
});
