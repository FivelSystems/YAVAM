import { useCallback, useEffect, useState } from 'react';
import { useIsPhone } from './useIsPhone';

type ViewMode = 'grid' | 'list';

const CHOSEN_VIEW_KEY = 'layout_chosenView';
const EARLIER_VIEW_KEY = 'layout_viewMode';

export interface LayoutSettings {
    viewMode: ViewMode;
    setViewMode: (v: ViewMode) => void;
    gridSize: number;
    setGridSize: (v: number) => void;
    minimizeOnClose: boolean;
    setMinimizeOnClose: (v: boolean) => void;
}

const readChosenView = (): ViewMode | null => {
    const chosen = localStorage.getItem(CHOSEN_VIEW_KEY);
    if (chosen === 'grid' || chosen === 'list') return chosen;
    // Earlier versions also saved the grid when nobody had chosen it.
    return localStorage.getItem(EARLIER_VIEW_KEY) === 'list' ? 'list' : null;
};

/** The view of this device: what was chosen on it, or the list on phones and the grid elsewhere. */
const useViewMode = () => {
    const isPhone = useIsPhone();
    const [chosenView, setChosenView] = useState(readChosenView);
    const setViewMode = useCallback((mode: ViewMode) => {
        localStorage.setItem(CHOSEN_VIEW_KEY, mode);
        setChosenView(mode);
    }, []);
    const defaultView: ViewMode = isPhone ? 'list' : 'grid';
    return { viewMode: chosenView ?? defaultView, setViewMode };
};

export const useLayoutSettings = (): LayoutSettings => {
    // -- State Initialization (Lazy Load) --
    const { viewMode, setViewMode } = useViewMode();

    const [gridSize, setGridSize] = useState(() => {
        const stored = localStorage.getItem('layout_gridSize');
        return stored ? parseInt(stored, 10) : 200;
    });

    const [minimizeOnClose, setMinimizeOnClose] = useState(() => {
        return localStorage.getItem('app_minimizeOnClose') === 'true';
    });

    // -- Persistence Effects --
    useEffect(() => {
        localStorage.setItem('layout_gridSize', String(gridSize));
    }, [gridSize]);

    // Sync Minimize setting to Backend
    useEffect(() => {
        localStorage.setItem('app_minimizeOnClose', String(minimizeOnClose));
        // @ts-ignore
        if (window.go && window.go.main && window.go.main.App) {
            // @ts-ignore
            window.go.main.App.SetMinimizeOnClose(minimizeOnClose);
        }
    }, [minimizeOnClose]);

    return {
        viewMode, setViewMode,
        gridSize, setGridSize,
        minimizeOnClose, setMinimizeOnClose
    };
};
