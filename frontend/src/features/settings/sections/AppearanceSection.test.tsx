import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppearanceSection } from './AppearanceSection';

const update = vi.fn();
vi.mock('../../appearance/AppearanceContext', () => ({ useAppearance: () => ({ appearance: { corners: 'soft', motion: 'full' }, update }) }));
vi.mock('../../appearance/components/ThemeEditor', () => ({ ThemeEditor: () => null }));
vi.mock('../../appearance/components/ThemePicker', () => ({ ThemePicker: () => null }));
vi.mock('../components/MenuNamesSetting', () => ({ MenuNamesSetting: () => null }));

it('applies corners and movement at once', () => {
    render(<AppearanceSection />);
    fireEvent.click(screen.getByText('Round'));
    fireEvent.click(screen.getByText('None'));
    expect(update.mock.calls).toEqual([[{ corners: 'round' }], [{ motion: 'off' }]]);
});
