import React, { createContext, useContext, useMemo, useState } from 'react';
import { useKeybindSubscription } from './KeybindContext';

export type Screen = 'library' | 'discover' | 'cleanup' | 'settings';

/** Where a setting is; see settingsIndex. */
export interface SettingPlace {
    section: string;
    title: string;
}

interface ScreenContextType {
    screen: Screen;
    setScreen: (screen: Screen) => void;
    /** The setting the settings page should open at next. */
    requestedSetting: SettingPlace | null;
    requestSetting: (place: SettingPlace | null) => void;
}

const ScreenContext = createContext<ScreenContextType | undefined>(undefined);

/** Which main screen is open. */
export const ScreenProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [screen, setScreen] = useState<Screen>('library');
    const [requestedSetting, requestSetting] = useState<SettingPlace | null>(null);
    const value = useMemo(() => ({ screen, setScreen, requestedSetting, requestSetting }), [screen, requestedSetting]);
    return <ScreenContext.Provider value={value}>{children}</ScreenContext.Provider>;
};

export const useScreenContext = () => {
    const context = useContext(ScreenContext);
    if (!context) throw new Error('useScreenContext must be used within ScreenProvider');
    return context;
};

const isWindowOpen = () => document.querySelector('[aria-modal="true"]') !== null;

/** A shortcut that acts on one screen, so it must do nothing while another screen or a window covers it. */
export const useScreenKeybind = (owner: Screen, actionId: string, callback: (e: KeyboardEvent) => void, deps: React.DependencyList = []) => {
    const { screen } = useScreenContext();
    useKeybindSubscription(actionId, e => { if (screen === owner && !isWindowOpen()) callback(e); }, [screen, owner, ...deps]);
};

export const useLibraryKeybind = (actionId: string, callback: (e: KeyboardEvent) => void, deps: React.DependencyList = []) => useScreenKeybind('library', actionId, callback, deps);
