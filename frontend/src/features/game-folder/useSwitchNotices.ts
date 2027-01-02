import { useEffect, useRef } from 'react';
import { useLibraryContext } from '../../context/LibraryContext';
import { usePackageContext } from '../../context/PackageContext';
import { useToasts } from '../../context/ToastContext';
import { onHostEvent } from '../../services/host';
import { LIBRARY_SWITCHED_EVENT, LibrarySwitched } from '../../services/librarySwitch';
import { isSamePath } from '../../utils/normalizePath';

/** Follows a library to AddonPackages, reads it there and says so. */
export const useSwitchNotices = () => {
    const { activeLibraryPath, followLibrary, nameOf } = useLibraryContext();
    const { scanLibrary } = usePackageContext();
    const { addToast } = useToasts();
    const latest = useRef({ activeLibraryPath, followLibrary, nameOf, scanLibrary, addToast });
    latest.current = { activeLibraryPath, followLibrary, nameOf, scanLibrary, addToast };

    useEffect(() => onHostEvent<LibrarySwitched>(LIBRARY_SWITCHED_EVENT, async ({ from, to }) => {
        const { nameOf: nameBefore, activeLibraryPath: openBefore } = latest.current;
        const name = nameBefore(from);
        const wasOpen = isSamePath(openBefore, from);
        latest.current.addToast(`${name} now uses AddonPackages. VaM loads what you add from now on.`, 'success');
        await latest.current.followLibrary(from, to);
        // The open library is read anyway once its folder is another one.
        if (!wasOpen) latest.current.scanLibrary(to);
    }), []);
};
