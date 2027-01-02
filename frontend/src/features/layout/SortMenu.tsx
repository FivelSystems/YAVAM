import { ArrowDownWideNarrow, ArrowDownZA, ArrowUpAZ, ArrowUpDown, ArrowUpNarrowWide, Calendar } from 'lucide-react';
import { Choice, ChoiceMenu } from '../../components/ui/ChoiceMenu';
import { useFilterContext } from '../../context/FilterContext';

const SORT_OPTIONS: Choice<string>[] = [
    { id: 'name-asc', label: 'Name, A to Z', Icon: ArrowUpAZ },
    { id: 'name-desc', label: 'Name, Z to A', Icon: ArrowDownZA },
    { id: 'date-newest', label: 'Newest first', Icon: Calendar },
    { id: 'date-oldest', label: 'Oldest first', Icon: Calendar },
    { id: 'size-desc', label: 'Largest first', Icon: ArrowDownWideNarrow },
    { id: 'size-asc', label: 'Smallest first', Icon: ArrowUpNarrowWide },
];

export const SortMenu = () => {
    const { sortMode, handleSortChange } = useFilterContext();
    return <ChoiceMenu title="Sort" Icon={ArrowUpDown} choices={SORT_OPTIONS} value={sortMode} onChange={handleSortChange} />;
};
