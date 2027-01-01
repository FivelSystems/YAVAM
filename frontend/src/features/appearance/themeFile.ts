import { cleanThemeName, newCustomTheme, STATUS_SEEDS, Theme, ThemeOverrides, ThemeSeeds } from './themes';

export const THEME_FILE_LIMIT_BYTES = 64 * 1024;

/** The properties a theme file can set. Everything else in a file is ignored. */
const FILE_PROPERTIES: Record<string, keyof ThemeSeeds | keyof ThemeOverrides> = {
    '--yavam-bg-primary': 'bg',
    '--yavam-text-primary': 'text',
    '--yavam-accent': 'accent',
    '--yavam-card-enabled': 'go',
    '--yavam-card-corrupt': 'danger',
    '--yavam-card-obsolete': 'warning',
    '--yavam-card-duplicate': 'duplicate',
    '--yavam-bg-secondary': 'surface',
    '--yavam-bg-card': 'raised',
    '--yavam-bg-modal': 'float',
    '--yavam-border': 'line',
    '--yavam-accent-secondary': 'link',
    '--yavam-text-secondary': 'text2',
    '--yavam-text-muted': 'text3',
};
const DECLARATION = /(--yavam-[a-z-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi;

export const toThemeFile = (theme: Theme): string => {
    const colours: Record<string, string | undefined> = { ...theme.seeds, ...theme.overrides };
    const declarations = Object.entries(FILE_PROPERTIES)
        .filter(([, key]) => colours[key])
        .map(([property, key]) => `    ${property}: ${colours[key]};`);
    return `/* YAVAM theme: ${cleanThemeName(theme.name)} */\n:root {\n${declarations.join('\n')}\n}\n`;
};

/** Returns null when the file does not set at least a background, text and accent colour. */
export const fromThemeFile = (contents: string, fileName: string): Theme | null => {
    if (contents.length > THEME_FILE_LIMIT_BYTES) return null;
    const colours: Record<string, string> = {};
    for (const [, property, colour] of contents.matchAll(DECLARATION)) {
        const key = FILE_PROPERTIES[property.toLowerCase()];
        if (key) colours[key] = colour.toLowerCase();
    }
    const { bg, text, accent, go, danger, warning, duplicate, ...overrides } = colours;
    if (!bg || !text || !accent) return null;
    return newCustomTheme({
        name: fileName.replace(/\.css$/i, ''),
        seeds: {
            bg, text, accent,
            go: go ?? STATUS_SEEDS.go,
            danger: danger ?? STATUS_SEEDS.danger,
            warning: warning ?? STATUS_SEEDS.warning,
            duplicate: duplicate ?? STATUS_SEEDS.duplicate,
        },
        overrides,
    });
};