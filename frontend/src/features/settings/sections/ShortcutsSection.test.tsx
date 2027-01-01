import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { KeybindProvider, useKeybindSubscription } from '../../../context/KeybindContext';
import { ShortcutsSection } from './ShortcutsSection';

const onPrivacy = vi.fn();
const PrivacyListener = () => {
    useKeybindSubscription('toggle_privacy', onPrivacy);
    return null;
};

const open = () => {
    onPrivacy.mockClear();
    render(<KeybindProvider><PrivacyListener /><ShortcutsSection /></KeybindProvider>);
};
const record = (now: string) => fireEvent.click(screen.getByRole('button', { name: `Change ${now}` }));
const press = (key: string, modifiers = {}) => fireEvent.keyDown(document.body, { key, ...modifiers });

describe('ShortcutsSection', () => {
    it('records a new combination, which then works, and resets it', () => {
        open();
        record('Toggle Privacy Mode, now V');
        press('Shift', { shiftKey: true });
        press('P', { shiftKey: true });
        expect(onPrivacy).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Change Toggle Privacy Mode, now Shift + P' })).toBeInTheDocument();

        press('P', { shiftKey: true });
        expect(onPrivacy).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Reset Toggle Privacy Mode' }));
        expect(screen.getByRole('button', { name: 'Change Toggle Privacy Mode, now V' })).toBeInTheDocument();
    });

    it('refuses a combination that is taken, and names its owner', () => {
        open();
        record('Toggle Privacy Mode, now V');
        press('f', { ctrlKey: true });
        expect(screen.getByRole('alert')).toHaveTextContent('Ctrl + F is already used for “Focus Search”');

        press('Escape');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Change Toggle Privacy Mode, now V' })).toBeInTheDocument();
    });

    it('recognises arrow keys that are already taken', () => {
        open();
        record('Toggle Privacy Mode, now V');
        press('ArrowLeft');
        expect(screen.getByRole('alert')).toHaveTextContent('← is already used for “Select Previous Package”');
    });
});
