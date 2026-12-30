import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MultiSelectBar } from './MultiSelectBar';

const setup = (overrides: Partial<React.ComponentProps<typeof MultiSelectBar>> = {}) => {
    const props = {
        count: 0,
        selectedBytes: 0,
        pageCount: 25,
        onSelectPage: vi.fn(),
        onClear: vi.fn(),
        onDelete: vi.fn(),
        onExit: vi.fn(),
        ...overrides,
    };
    render(<MultiSelectBar {...props} />);
    return props;
};

describe('MultiSelectBar', () => {
    it('disables delete and clear with an empty selection', () => {
        setup();
        expect(screen.getByRole('button', { name: /delete/i })).toBeDisabled();
        expect(screen.getByRole('button', { name: /clear/i })).toBeDisabled();
        expect(screen.getByText('0 selected')).toBeInTheDocument();
    });

    it('shows the count and size once packages are selected', () => {
        setup({ count: 3, selectedBytes: 2048 });
        expect(screen.getByText('3 selected')).toBeInTheDocument();
        expect(screen.getByText('2 KB')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /delete \(3\)/i })).toBeEnabled();
    });

    it('forwards the bulk actions', async () => {
        const props = setup({ count: 2, selectedBytes: 1024 });
        const user = userEvent.setup();

        await user.click(screen.getByRole('button', { name: /select page/i }));
        await user.click(screen.getByRole('button', { name: /delete/i }));
        await user.click(screen.getByRole('button', { name: /clear/i }));
        await user.click(screen.getByRole('button', { name: /done/i }));

        expect(props.onSelectPage).toHaveBeenCalledOnce();
        expect(props.onDelete).toHaveBeenCalledOnce();
        expect(props.onClear).toHaveBeenCalledOnce();
        expect(props.onExit).toHaveBeenCalledOnce();
    });
});
