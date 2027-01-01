import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LayoutSettings } from '../../../hooks/useLayoutSettings';
import { BrowsingSection } from './BrowsingSection';

const filter = { itemsPerPage: 30, setItemsPerPage: vi.fn() };
vi.mock('../../../context/FilterContext', () => ({ useFilterContext: () => filter }));

it('offers the page size of an earlier version next to the usual ones', () => {
    render(<BrowsingSection layout={{ gridSize: 200 } as LayoutSettings} />);
    const sizes = [...screen.getByRole('group', { name: 'Packages per page' }).children];
    expect(sizes.map(({ textContent }) => textContent)).toEqual(['25', '30', '50', '100', '200']);
    fireEvent.click(sizes[3]);
    expect(filter.setItemsPerPage).toHaveBeenCalledWith(100);
});
