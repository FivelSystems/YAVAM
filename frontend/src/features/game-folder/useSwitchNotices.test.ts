import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { LibrarySwitched } from '../../services/librarySwitch';
import { useSwitchNotices } from './useSwitchNotices';

const GAME = 'D:\\VaM', PACKAGES = 'D:\\VaM\\AddonPackages';
const host = vi.hoisted(() => ({ announce: async (_switched: unknown): Promise<void> => undefined }));
const library = vi.hoisted(() => ({ activeLibraryPath: '', followLibrary: vi.fn(async () => undefined), nameOf: () => 'Main' }));
const scanLibrary = vi.hoisted(() => vi.fn());
const addToast = vi.hoisted(() => vi.fn());
vi.mock('../../services/host', () => ({ onHostEvent: (_name: string, listener: typeof host.announce) => { host.announce = listener; return () => undefined; } }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => library }));
vi.mock('../../context/PackageContext', () => ({ usePackageContext: () => ({ scanLibrary }) }));
vi.mock('../../context/ToastContext', () => ({ useToasts: () => ({ addToast }) }));

const announce = (switched: LibrarySwitched) => act(() => host.announce(switched));

describe('a library that switched to AddonPackages', () => {
    beforeEach(() => vi.clearAllMocks());

    it('stays open, and is not read twice', async () => {
        library.activeLibraryPath = GAME;
        renderHook(() => useSwitchNotices());
        await announce({ from: GAME, to: PACKAGES });
        expect(library.followLibrary).toHaveBeenCalledWith(GAME, PACKAGES);
        expect(addToast).toHaveBeenCalledWith(expect.stringContaining('Main now uses AddonPackages'), 'success');
        expect(scanLibrary).not.toHaveBeenCalled();
    });

    it('is read in the background while another one is open', async () => {
        library.activeLibraryPath = 'E:\\Third';
        renderHook(() => useSwitchNotices());
        await announce({ from: GAME, to: PACKAGES });
        expect(scanLibrary).toHaveBeenCalledExactlyOnceWith(PACKAGES);
    });
});
