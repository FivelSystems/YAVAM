import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import Modal from './Modal';

const pressEscape = () => fireEvent.keyDown(window, { key: 'Escape' });
const clickBeside = (title: string) => fireEvent.click(screen.getByRole('dialog', { name: title }).previousElementSibling!);

describe('Modal', () => {
    it('closes only the topmost window on Escape', () => {
        const [closeLower, closeUpper] = [vi.fn(), vi.fn()];
        const windows = (isUpperOpen: boolean) => (
            <>
                <Modal isOpen={isUpperOpen} onClose={closeUpper} title="Upper">b</Modal>
                <Modal isOpen onClose={closeLower} title="Lower">a</Modal>
            </>
        );
        const { rerender } = render(windows(false));
        rerender(windows(true));
        pressEscape();
        expect(closeUpper).toHaveBeenCalledOnce();
        expect(closeLower).not.toHaveBeenCalled();

        rerender(windows(false));
        pressEscape();
        expect(closeLower).toHaveBeenCalledOnce();
    });

    it('stays open when it is persistent, except for its close button', () => {
        const close = vi.fn();
        render(<Modal isOpen isPersistent onClose={close} title="Typing">a</Modal>);
        pressEscape();
        clickBeside('Typing');
        expect(close).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: /close/i }));
        expect(close).toHaveBeenCalledOnce();
    });
});
