import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PageSizeSelect } from './PageSizeSelect';
import { ITEMS_PER_PAGE_OPTIONS, clampItemsPerPage, DEFAULT_ITEMS_PER_PAGE } from '../../utils/pagination';

const select = () => screen.getByLabelText('Packages per page') as HTMLSelectElement;

describe('PageSizeSelect', () => {
    it('offers the preset sizes and marks the current one', () => {
        render(<PageSizeSelect value={100} onChange={vi.fn()} />);

        expect(select().value).toBe('100');
        expect(Array.from(select().options).map(o => o.value))
            .toEqual(ITEMS_PER_PAGE_OPTIONS.map(String));
    });

    it('keeps a custom size that is not a preset', () => {
        render(<PageSizeSelect value={37} onChange={vi.fn()} />);

        expect(Array.from(select().options).map(o => Number(o.value))).toContain(37);
        expect(select().value).toBe('37');
    });

    it('reports the chosen size as a number', async () => {
        const onChange = vi.fn();
        render(<PageSizeSelect value={50} onChange={onChange} />);

        await userEvent.selectOptions(select(), '200');

        expect(onChange).toHaveBeenCalledWith(200);
    });
});

describe('clampItemsPerPage', () => {
    it('falls back to the default for garbage input', () => {
        expect(clampItemsPerPage(Number.NaN)).toBe(DEFAULT_ITEMS_PER_PAGE);
    });

    it('keeps values inside 1..1000', () => {
        expect(clampItemsPerPage(0)).toBe(1);
        expect(clampItemsPerPage(-10)).toBe(1);
        expect(clampItemsPerPage(5000)).toBe(1000);
        expect(clampItemsPerPage(99.6)).toBe(100);
    });
});
