import { Box, Clapperboard, LucideIcon, PersonStanding, Plug, Shirt, UserRound, Waves } from 'lucide-react';
import { useFilterContext } from '../../context/FilterContext';
import { addToken, clearField, hasField, hasToken, removeToken, toggleToken } from '../../utils/search';

/** The categories with a permanent shortcut. `type` is the value the scanner assigns to a package. */
export const CATEGORIES: { type: string; label: string; Icon: LucideIcon }[] = [
    { type: 'Look', label: 'Looks', Icon: UserRound },
    { type: 'Scene', label: 'Scenes', Icon: Clapperboard },
    { type: 'Clothing', label: 'Clothing', Icon: Shirt },
    { type: 'Hair', label: 'Hair', Icon: Waves },
    { type: 'Pose', label: 'Poses', Icon: PersonStanding },
    { type: 'Asset', label: 'Assets', Icon: Box },
    { type: 'Plugin', label: 'Plugins', Icon: Plug },
];

export interface CategoryShortcuts {
    isActive: (type: string) => boolean;
    isShowingAll: boolean;
    showAll: () => void;
    pick: (type: string, e: Pick<React.MouseEvent, 'ctrlKey' | 'metaKey'>) => void;
}

/**
 * The shortcuts of a screen, which only edit its query. Picking a category shows only that one, and picking the only active one shows everything.
 * Ctrl+click (Cmd+click on macOS) adds a category to the picked ones or removes it.
 */
export const categoryShortcuts = (searchQuery: string, setSearchQuery: (query: string) => void): CategoryShortcuts => {
    const queryWithoutCategory = clearField(searchQuery, 'type');
    const isActive = (type: string) => hasToken(searchQuery, 'type', type);
    return {
        isActive,
        isShowingAll: !hasField(searchQuery, 'type'),
        showAll: () => setSearchQuery(queryWithoutCategory),
        pick: (type, e) => {
            if (e.ctrlKey || e.metaKey) return setSearchQuery(toggleToken(searchQuery, 'type', type));
            const isOnlyActive = isActive(type) && !hasField(removeToken(searchQuery, 'type', type), 'type');
            setSearchQuery(isOnlyActive ? queryWithoutCategory : addToken(queryWithoutCategory, 'type', type));
        },
    };
};

export const useCategoryShortcuts = (): CategoryShortcuts => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    return categoryShortcuts(searchQuery, setSearchQuery);
};
