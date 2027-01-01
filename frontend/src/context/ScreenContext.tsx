import React, { createContext, useContext, useMemo, useState } from 'react';
import { useKeybindSubscription } from './KeybindContext';

export type Screen = 'library' | 'cleanup' | 'settings';

interface ScreenContextType {
    screen: Screen;
    setScreen: (screen: Screen) => void;
}

const ScreenContext = createContext<ScreenContextType | undefined>(undefined);

/** Which main screen is open. */
export const ScreenProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [screen, setScreen] = useState<Screen>('library');
    const value = useMemo(() => ({ screen, setScreen }), [screen]);
    return <ScreenContext.Provider value={value}>{children}</ScreenContext.Provider>;
};

export const useScreenContext = () => {
    const context = useContext(ScreenContext);
    if (!context) throw new Error('useScreenContext must be used within ScreenProvider');
    return context;
};

/** A shortcut that acts on the package grid, so it must do nothing while another screen covers it. */
export const useLibraryKeybind = (actionId: string, callback: (e: KeyboardEvent) => void, deps: React.DependencyList = []) => {
    const { screen } = useScreenContext();
    useKeybindSubscription(actionId, e => { if (screen === 'library') callback(e); }, [screen, ...deps]);
};
