import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { KeybindProvider } from './KeybindContext';
import { ScreenProvider, useLibraryKeybind, useScreenContext } from './ScreenContext';

const ran = vi.fn();
let screens: ReturnType<typeof useScreenContext>;
const Probe = ({ hasWindow }: { hasWindow: boolean }) => {
    screens = useScreenContext();
    useLibraryKeybind('select_all', ran);
    return hasWindow ? <div role="dialog" aria-modal="true" /> : null;
};
const tree = (hasWindow: boolean) => <KeybindProvider><ScreenProvider><Probe hasWindow={hasWindow} /></ScreenProvider></KeybindProvider>;
const press = () => fireEvent.keyDown(document.body, { key: 'a', ctrlKey: true });

describe('useLibraryKeybind', () => {
    afterEach(() => {
        cleanup();
        ran.mockClear();
    });

    it('works only while nothing covers the grid', () => {
        const { rerender } = render(tree(false));
        press();
        expect(ran).toHaveBeenCalledTimes(1);

        rerender(tree(true));
        press();
        rerender(tree(false));
        act(() => screens.setScreen('cleanup'));
        press();
        expect(ran).toHaveBeenCalledTimes(1);

        act(() => screens.setScreen('library'));
        press();
        expect(ran).toHaveBeenCalledTimes(2);
    });
});
