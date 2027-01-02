import { Screen, useScreenKeybind } from '../context/ScreenContext';
import { FIRST_PAGE } from '../utils/pagination';

interface ListKeybindOptions {
    navigate: (direction: -1 | 1, adds: boolean) => void;
    selectPage: () => void;
    clearSelection: () => void;
    hasSelection: boolean;
    page: number;
    lastPage: number;
    goToPage: (page: number) => void;
}

/** The keys that move through a grid of packages and its pages. */
export const useListKeybinds = (screen: Screen, { navigate, selectPage, clearSelection, hasSelection, page, lastPage, goToPage }: ListKeybindOptions) => {
    const useKey = (action: string, run: () => void) =>
        useScreenKeybind(screen, action, event => { event.preventDefault(); run(); }, [navigate, selectPage, page, lastPage, goToPage]);

    useKey('select_all', selectPage);
    useKey('select_next', () => navigate(1, false));
    useKey('select_prev', () => navigate(-1, false));
    useKey('select_next_add', () => navigate(1, true));
    useKey('select_prev_add', () => navigate(-1, true));
    useKey('prev_page', () => { if (page > FIRST_PAGE) goToPage(page - 1); });
    useKey('next_page', () => { if (page < lastPage) goToPage(page + 1); });
    useScreenKeybind(screen, 'clear_selection', event => {
        if (!hasSelection) return;
        event.preventDefault();
        clearSelection();
    }, [hasSelection, clearSelection]);
};
