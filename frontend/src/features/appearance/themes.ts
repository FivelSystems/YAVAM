import { fromHsl, HEX_COLOUR, luminance } from './colour';

/** The colours a person chooses. Every other colour is derived from them. */
export interface ThemeSeeds {
    bg: string;
    text: string;
    accent: string;
    go: string;
    danger: string;
    warning: string;
    duplicate: string;
}

/** Derived colours a theme can set by hand. */
export interface ThemeOverrides {
    surface: string;
    raised: string;
    float: string;
    line: string;
    lineStrong: string;
    text2: string;
    text3: string;
    link: string;
    heart: string;
    star: string;
}

export interface Theme {
    id: string;
    name: string;
    seeds: ThemeSeeds;
    overrides?: Partial<ThemeOverrides>;
    isCustom?: boolean;
}

export const DEFAULT_THEME_ID = 'classic';
const DARK_BELOW_LUMINANCE = 0.4;
const NAME_LIMIT = 40;

export const STATUS_SEEDS = { go: '#86e8b8', danger: '#ff8557', warning: '#ffcb6b', duplicate: '#c9a4ff' };

export const BUILT_IN_THEMES: Theme[] = [
    {
        // The colours of YAVAM 1.x, for people who prefer what they know.
        id: 'classic', name: 'Classic',
        seeds: { bg: '#111827', text: '#f3f4f6', accent: '#2563eb', go: '#22c55e', danger: '#ef4444', warning: '#eab308', duplicate: '#a855f7' },
        overrides: { surface: '#1f2937', raised: '#2b3544', float: '#374151', line: '#374151', lineStrong: '#4b5563', text2: '#d1d5db', text3: '#9ca3af', link: '#60a5fa', heart: '#f472b6', star: '#facc15' },
    },
    {
        id: 'rose', name: 'Rose',
        seeds: { bg: '#1a0e15', text: '#fff1ea', accent: '#ff5c8a', ...STATUS_SEEDS },
        overrides: { surface: '#26151f', raised: '#38212d', float: '#452938', line: '#4d3040', lineStrong: '#7d5367', text2: '#e2c3cb', text3: '#b8969f', link: '#ff9db8' },
    },
    {
        id: 'graphite', name: 'Graphite',
        seeds: { bg: '#0e0f11', text: '#f2f3f5', accent: '#3dd6c0', go: '#3dd6c0', danger: '#ff6b6b', warning: '#f2b84b', duplicate: '#b98cff' },
        overrides: { surface: '#16171a', raised: '#1e2024', float: '#25282d', line: '#2e3137', lineStrong: '#4a4f58', text2: '#b4b8c0', text3: '#9298a2', link: '#7fe7d8', heart: '#ff7ab2', star: '#f5c84c' },
    },
    { id: 'grape', name: 'Grape', seeds: { bg: '#15101f', text: '#f4eeff', accent: '#a98bff', ...STATUS_SEEDS, duplicate: '#8fc7ff' } },
    { id: 'matcha', name: 'Matcha', seeds: { bg: '#111a14', text: '#eff6ea', accent: '#9ad46b', ...STATUS_SEEDS, go: '#7fe0c4' } },
    { id: 'amoled', name: 'AMOLED', seeds: { bg: '#000000', text: '#f5f5f7', accent: '#ff5c8a', ...STATUS_SEEDS } },
    { id: 'light', name: 'Light', seeds: { bg: '#fdf8f5', text: '#33222b', accent: '#d92e68', go: '#187a52', danger: '#c23a10', warning: '#8a5a00', duplicate: '#7340c9' } },
    { id: 'mocha', name: 'Catppuccin Mocha', seeds: { bg: '#1e1e2e', text: '#cdd6f4', accent: '#cba6f7', go: '#a6e3a1', danger: '#f38ba8', warning: '#f9e2af', duplicate: '#89b4fa' } },
    { id: 'latte', name: 'Catppuccin Latte', seeds: { bg: '#eff1f5', text: '#4c4f69', accent: '#8839ef', go: '#40a02b', danger: '#d20f39', warning: '#df8e1d', duplicate: '#1e66f5' } },
    { id: 'ocean', name: 'Base16 Ocean', seeds: { bg: '#2b303b', text: '#eff1f5', accent: '#8fa1b3', go: '#a3be8c', danger: '#bf616a', warning: '#ebcb8b', duplicate: '#b48ead' } },
];

const findBuiltIn = (id: string) => BUILT_IN_THEMES.find(theme => theme.id === id)!;
export const DEFAULT_THEME = findBuiltIn(DEFAULT_THEME_ID);

export const isDarkTheme = ({ bg }: ThemeSeeds) => luminance(bg) < DARK_BELOW_LUMINANCE;

export const cleanThemeName = (name: string) =>
    name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, NAME_LIMIT) || 'My theme';

export const newCustomTheme = (theme: Omit<Theme, 'id' | 'isCustom'>): Theme =>
    ({ ...theme, name: cleanThemeName(theme.name), id: `custom-${Date.now()}`, isCustom: true });

const SEED_KEYS = Object.keys(DEFAULT_THEME.seeds) as (keyof ThemeSeeds)[];

/** Guards values read from storage: they end up in style properties, so only plain colours may pass. */
export const isTheme = (value: unknown): value is Theme => {
    const theme = value as Theme | null;
    return typeof theme?.id === 'string'
        && typeof theme.name === 'string'
        && SEED_KEYS.every(key => HEX_COLOUR.test(theme.seeds?.[key]))
        && Object.values(theme.overrides ?? {}).every(colour => HEX_COLOUR.test(colour));
};

const LEAD_HUE_OFFSETS = [0, 30, 150, 180, 210, 330];
const LIGHT_THEME_CHANCE = 0.25;

/** Random colours that still belong together: one hue tints the background and a related one leads. */
export const surpriseSeeds = (random = Math.random): ThemeSeeds => {
    const hue = random() * 360;
    const leadHue = (hue + LEAD_HUE_OFFSETS[Math.floor(random() * LEAD_HUE_OFFSETS.length)]) % 360;
    if (random() < LIGHT_THEME_CHANCE) {
        return { ...findBuiltIn('light').seeds, bg: fromHsl(hue, 0.5, 0.97), text: fromHsl(hue, 0.4, 0.15), accent: fromHsl(leadHue, 0.65, 0.45) };
    }
    return { ...STATUS_SEEDS, bg: fromHsl(hue, 0.28, 0.08), text: fromHsl(hue, 0.4, 0.95), accent: fromHsl(leadHue, 0.85, 0.7) };
};