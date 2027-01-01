import { expect, it, vi } from 'vitest';
import { fakeDiscover } from '../../../test/fakeDiscover';
import { fireEvent, render, screen } from '@testing-library/react';
import { PrivacySettings } from '../../../hooks/usePrivacySettings';
import { PrivacySection } from './PrivacySection';

vi.mock('../../../features/discover/DiscoverContext', () => ({ useDiscover: () => fakeDiscover }));

vi.mock('../../../context/KeybindContext', () => ({ useKeybind: () => ({ definitions: [] }) }));
vi.mock('../../appearance/components/AppIcon', () => ({ AppIcon: () => null }));

it('switches each part of private mode on its own', () => {
    const privacy = {
        censorThumbnails: false, setCensorThumbnails: vi.fn(),
        blurAmount: 10, setBlurAmount: vi.fn(),
        hidePackageNames: true, setHidePackageNames: vi.fn(),
        hideCreatorNames: false, setHideCreatorNames: vi.fn(),
    } as unknown as PrivacySettings;
    render(<PrivacySection privacy={privacy} />);
    fireEvent.click(screen.getByRole('switch', { name: /Hide what is on screen/ }));
    fireEvent.click(screen.getByRole('switch', { name: /Hide package names too/ }));
    expect(privacy.setCensorThumbnails).toHaveBeenCalledWith(true);
    expect(privacy.setHidePackageNames).toHaveBeenCalledWith(false);
    expect(privacy.setHideCreatorNames).not.toHaveBeenCalled();
});
