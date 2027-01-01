import { BUILT_IN_THEMES, DEFAULT_THEME, DEFAULT_THEME_ID, isDarkTheme, isTheme, Theme } from './themes';
import { themeVariables } from './themeVariables';

export const CORNERS = ['sharp', 'soft', 'round'] as const;
export const MOTIONS = ['full', 'calm', 'off'] as const;
export type Corners = typeof CORNERS[number];
export type Motion = typeof MOTIONS[number];

/** How this device shows the interface. Kept in localStorage, so a phone and the desktop can differ. */
export interface Appearance {
    themeId: string;
    corners: Corners;
    motion: Motion;
    customThemes: Theme[];
}

const STORAGE_KEY = 'yavam-appearance';
const ROUNDNESS: Record<Corners, string> = { sharp: '.3', soft: '1', round: '1.5' };

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
    options.includes(value as T) ? value as T : fallback;

export const loadAppearance = (): Appearance => {
    let saved: Partial<Appearance> = {};
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
    } catch {
        // Blocked or damaged storage only costs the saved choice.
    }
    return {
        themeId: typeof saved.themeId === 'string' ? saved.themeId : DEFAULT_THEME_ID,
        corners: oneOf(saved.corners, CORNERS, 'soft'),
        motion: oneOf(saved.motion, MOTIONS, 'full'),
        customThemes: Array.isArray(saved.customThemes) ? saved.customThemes.filter(isTheme) : [],
    };
};

export const saveAppearance = (appearance: Appearance) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    } catch {
        // The choice then lasts until the window closes.
    }
};

export const themesOf = ({ customThemes }: Appearance): Theme[] => [...BUILT_IN_THEMES, ...customThemes];

export const activeTheme = (appearance: Appearance): Theme =>
    themesOf(appearance).find(theme => theme.id === appearance.themeId) ?? DEFAULT_THEME;

export const applyAppearance = (appearance: Appearance, root = document.documentElement) => {
    const theme = activeTheme(appearance);
    Object.entries(themeVariables(theme)).forEach(([name, colour]) => root.style.setProperty(name, colour));
    root.style.setProperty('--round', ROUNDNESS[appearance.corners]);
    root.style.colorScheme = isDarkTheme(theme.seeds) ? 'dark' : 'light';
    root.dataset.motion = appearance.motion;
};