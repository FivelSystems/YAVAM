import React, { createContext, useContext, useMemo, useState } from 'react';
import { useLibraryContext } from '../../context/LibraryContext';

export type LibraryWindowName = 'libraries' | 'add' | 'password' | 'unlock' | 'move' | 'switch' | 'duplicate' | 'zip' | 'remove' | 'unread-files';

interface LibraryWindow {
    name: LibraryWindowName;
    /** The library it is about. */
    path: string;
}

interface LibraryWindowContextType {
    window: LibraryWindow | null;
    /** Opens a window. One opened from the libraries window leads back to it. */
    open: (name: LibraryWindowName, path?: string) => void;
    /** Leads back to where the window was opened from. */
    close: () => void;
    closeAll: () => void;
}

const LibraryWindowContext = createContext<LibraryWindowContextType | undefined>(undefined);

export const LibraryWindowProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { activeLibraryPath } = useLibraryContext();
    const [windows, setWindows] = useState<LibraryWindow[]>([]);

    const value = useMemo(() => ({
        window: windows[windows.length - 1] ?? null,
        open: (name: LibraryWindowName, path = activeLibraryPath) => setWindows(previous => [...previous, { name, path }]),
        close: () => setWindows(previous => previous.slice(0, -1)),
        closeAll: () => setWindows([]),
    }), [windows, activeLibraryPath]);
    return <LibraryWindowContext.Provider value={value}>{children}</LibraryWindowContext.Provider>;
};

export const useLibraryWindow = () => {
    const context = useContext(LibraryWindowContext);
    if (!context) throw new Error('useLibraryWindow must be used within LibraryWindowProvider');
    return context;
};
