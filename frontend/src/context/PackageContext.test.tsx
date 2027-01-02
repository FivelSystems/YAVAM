import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PackageProvider } from './PackageContext';

const access = { canEdit: false };
const scanPackages = vi.fn();

vi.mock('../hooks/useLibraryAccess', () => ({ useLibraryAccess: () => ({ canEdit: () => access.canEdit, isLocked: () => false }) }));
vi.mock('../hooks/useUsage', () => ({ useUsage: () => ({ usageGap: '', unreadIn: [], isOwnChecked: true, ownFamilies: new Set() }) }));
vi.mock('../hooks/useTakenDown', () => ({ useTakenDown: () => ({ takenDownGap: '', takenDown: {}, askTakenDownAgain: vi.fn() }) }));
vi.mock('../hooks/usePackages', () => ({ usePackages: () => ({ packages: [], loading: false, scanPackages, cancelScan: vi.fn(), setPackages: vi.fn() }) }));
vi.mock('../hooks/useOtherLibraries', () => ({ useOtherLibraries: () => ({ otherPackages: [], updateOtherPackages: vi.fn(), reloadOtherLibrary: vi.fn() }) }));
vi.mock('../hooks/useBackgroundScans', () => ({ useBackgroundScans: () => ({ scanInBackground: vi.fn(), stopBackgroundScan: vi.fn() }) }));
vi.mock('./KeybindContext', () => ({ useKeybindSubscription: () => undefined }));
vi.mock('./LibraryContext', () => {
    const library = { activeLibraryPath: 'D:/library', shownLibraries: ['D:/library'], isMixed: false, nameOf: String, libraryOf: String };
    return { useLibraryContext: () => library };
});

describe('PackageProvider', () => {
    beforeEach(() => {
        access.canEdit = false;
        scanPackages.mockClear();
    });

    it('scans a library that was open before this device knew it may scan it', () => {
        const { rerender } = render(<PackageProvider>{null}</PackageProvider>);
        access.canEdit = true;
        rerender(<PackageProvider>{null}</PackageProvider>);
        expect(scanPackages).toHaveBeenCalledTimes(2);
    });

    it('does not scan again when nothing changed', () => {
        const { rerender } = render(<PackageProvider>{null}</PackageProvider>);
        rerender(<PackageProvider>{null}</PackageProvider>);
        expect(scanPackages).toHaveBeenCalledTimes(1);
    });
});
