import { createContext, ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { activeTheme, Appearance, applyAppearance, loadAppearance, saveAppearance, themesOf } from './appearance';
import { showAppIcon } from './appIcon';
import { cleanThemeName, DEFAULT_THEME_ID, newCustomTheme, Theme, ThemeSeeds } from './themes';

interface AppearanceContextType {
    appearance: Appearance;
    theme: Theme;
    themes: Theme[];
    update: (patch: Partial<Appearance>) => void;
    addTheme: (theme: Theme) => void;
    /** Editing a built-in theme starts a copy, so the original is always there to return to. */
    editSeeds: (patch: Partial<ThemeSeeds>) => void;
    renameTheme: (name: string) => void;
    deleteTheme: () => void;
}

/** Dragging in a colour picker changes the theme many times a second. */
const ICON_DELAY_MS = 250;

const AppearanceContext = createContext<AppearanceContextType | undefined>(undefined);

export const AppearanceProvider = ({ children }: { children: ReactNode }) => {
    const [appearance, setAppearance] = useState(loadAppearance);

    // Before paint, so the window never flashes in another theme.
    useLayoutEffect(() => {
        applyAppearance(appearance);
        saveAppearance(appearance);
    }, [appearance]);

    const theme = activeTheme(appearance);
    useEffect(() => {
        const timer = setTimeout(() => showAppIcon(theme).catch(error => console.warn('The app icon could not be changed', error)), ICON_DELAY_MS);
        return () => clearTimeout(timer);
    }, [theme]);

    const update = useCallback((patch: Partial<Appearance>) => setAppearance(previous => ({ ...previous, ...patch })), []);

    const value = useMemo<AppearanceContextType>(() => {
        const { customThemes } = appearance;
        const addTheme = (added: Theme) => update({ customThemes: [...customThemes, added], themeId: added.id });
        const changeCustom = (change: (custom: Theme) => Theme) =>
            update({ customThemes: customThemes.map(custom => (custom.id === theme.id ? change(custom) : custom)) });
        return {
            appearance, theme, themes: themesOf(appearance), update, addTheme,
            editSeeds: patch => {
                const seeds = { ...theme.seeds, ...patch };
                if (theme.isCustom) changeCustom(custom => ({ ...custom, seeds, overrides: undefined }));
                else addTheme(newCustomTheme({ name: `My ${theme.name}`, seeds }));
            },
            renameTheme: name => changeCustom(custom => ({ ...custom, name: cleanThemeName(name) })),
            deleteTheme: () => update({ customThemes: customThemes.filter(custom => custom.id !== theme.id), themeId: DEFAULT_THEME_ID }),
        };
    }, [appearance, theme, update]);

    return (
        <AppearanceContext.Provider value={value}>
            <MotionConfig reducedMotion={appearance.motion === 'off' ? 'always' : 'user'}>{children}</MotionConfig>
        </AppearanceContext.Provider>
    );
};

export const useAppearance = () => {
    const context = useContext(AppearanceContext);
    if (!context) throw new Error('useAppearance must be used within AppearanceProvider');
    return context;
};