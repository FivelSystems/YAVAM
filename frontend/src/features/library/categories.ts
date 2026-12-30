import { Box, Clapperboard, LucideIcon, PersonStanding, Plug, Shirt, UserRound, Waves } from 'lucide-react';
import { useFilterContext } from '../../context/FilterContext';
import { addToken, clearField, hasField, hasToken } from '../../utils/search';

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

export const hasCategoryShortcut = (type: string) => CATEGORIES.some(category => category.type.toLowerCase() === type.toLowerCase());

/** Browses one category at a time: picking one replaces the previous, picking it again shows everything. */
export const useCategoryShortcuts = () => {
    const { searchQuery, setSearchQuery } = useFilterContext();
    const queryWithoutCategory = clearField(searchQuery, 'type');
    const isActive = (type: string) => hasToken(searchQuery, 'type', type);
    return {
        isActive,
        isShowingAll: !hasField(searchQuery, 'type'),
        showAll: () => setSearchQuery(queryWithoutCategory),
        pick: (type: string) => setSearchQuery(isActive(type) ? queryWithoutCategory : addToken(queryWithoutCategory, 'type', type)),
    };
};
