import { beforeEach, describe, expect, it } from 'vitest';
import { applyAppearance, loadAppearance, saveAppearance } from './appearance';
import { contrast, mix, READABLE_CONTRAST } from './colour';
import { fromThemeFile, THEME_FILE_LIMIT_BYTES, toThemeFile } from './themeFile';
import { BUILT_IN_THEMES, DEFAULT_THEME, surpriseSeeds, Theme } from './themes';
import { themeVariables } from './themeVariables';

const PANELS = ['--bg', '--surface', '--raised', '--float', 'chip'];
const TEXTS = ['--text', '--text-2', '--text-3', '--accent-text', '--go', '--danger', '--warning', '--duplicate'];
const FILLS = [['--on-accent', '--accent'], ['--on-accent', '--accent-hi'], ['--on-status', '--go'], ['--on-status', '--danger'], ['--on-status', '--warning'], ['--on-status', '--duplicate'], ['--on-text', '--text']];

const unreadablePairs = (theme: Theme) => {
    const colours = themeVariables(theme);
    const variables: Record<string, string> = { ...colours, chip: mix(colours['--float'], colours['--text'], 0.1) };
    return [...TEXTS.flatMap(text => PANELS.map(panel => [text, panel])), ...FILLS]
        .filter(([text, panel]) => contrast(variables[text], variables[panel]) < READABLE_CONTRAST)
        .map(([text, panel]) => `${text} on ${panel}: ${contrast(variables[text], variables[panel]).toFixed(2)}`);
};

describe('themes', () => {
    it.each(BUILT_IN_THEMES.map(theme => [theme.name, theme] as const))('%s can be read everywhere', (_, theme) => {
        expect(unreadablePairs(theme)).toEqual([]);
    });

    it('keeps random themes readable', () => {
        let seed = 7;
        const repeatableRandom = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let attempt = 0; attempt < 200; attempt++) {
            const seeds = surpriseSeeds(repeatableRandom);
            expect(unreadablePairs({ id: 'x', name: 'x', seeds }), JSON.stringify(seeds)).toEqual([]);
        }
    });

    it('keeps the worst choice readable', () => {
        const seeds = { ...DEFAULT_THEME.seeds, bg: '#808080', text: '#808080' };
        expect(contrast(themeVariables({ id: 'x', name: 'x', seeds })['--text'], '#808080')).toBeGreaterThan(READABLE_CONTRAST);
    });
});

describe('theme files', () => {
    it('reads back what it wrote', () => {
        const read = fromThemeFile(toThemeFile(DEFAULT_THEME), 'Evening.css');
        expect(read).toMatchObject({ name: 'Evening', isCustom: true, seeds: DEFAULT_THEME.seeds });
        expect(DEFAULT_THEME.overrides).toMatchObject(read!.overrides!);
    });

    it('takes only known plain colours and refuses anything else', () => {
        const css = '--yavam-bg-primary: #000000; --yavam-text-primary: #ffffff; --yavam-accent: #ff0000; --yavam-border: url(https://example.com); --other: #123456;';
        expect(fromThemeFile(css, 'a<b>.css')).toMatchObject({ name: 'ab', overrides: {} });
        expect(fromThemeFile('body { color: #ffffff; }', 'page.css')).toBeNull();
        expect(fromThemeFile(css + ' '.repeat(THEME_FILE_LIMIT_BYTES), 'big.css')).toBeNull();
    });
});

describe('saved appearance', () => {
    beforeEach(() => localStorage.clear());

    it('starts with Classic, soft corners and full movement', () => {
        expect(loadAppearance()).toEqual({ themeId: 'classic', corners: 'soft', motion: 'full', customThemes: [] });
    });

    it('ignores damaged values', () => {
        localStorage.setItem('yavam-appearance', '{ not json');
        expect(loadAppearance().themeId).toBe('classic');
        localStorage.setItem('yavam-appearance', JSON.stringify({ themeId: 4, corners: 'spiky', motion: null, customThemes: [{ id: 'x', name: 'x', seeds: { bg: 'url(x)' } }] }));
        expect(loadAppearance()).toEqual({ themeId: 'classic', corners: 'soft', motion: 'full', customThemes: [] });
    });

    it('applies what was saved', () => {
        saveAppearance({ themeId: 'light', corners: 'sharp', motion: 'off', customThemes: [] });
        const root = document.createElement('div');
        applyAppearance(loadAppearance(), root);
        expect(root.style.getPropertyValue('--bg')).toBe('#fdf8f5');
        expect(root.style.getPropertyValue('--round')).toBe('.3');
        expect(root.style.colorScheme).toBe('light');
        expect(root.dataset.motion).toBe('off');
    });
});