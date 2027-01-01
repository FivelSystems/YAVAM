import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { VarPackage } from '../../types';
import { CleanupScreen } from './CleanupScreen';

const LIBRARY = 'C:\\VaM';
const PRIVACY = { censorThumbnails: false, blurAmount: 0, hidePackageNames: false, hideCreatorNames: false };

const makePackage = (relativePath: string, extra: Partial<VarPackage> = {}): VarPackage => {
    const fileName = relativePath.split('\\').pop()!;
    const [creator, packageName, version] = fileName.split('.');
    return { filePath: `${LIBRARY}\\${relativePath}`, fileName, size: 100, isEnabled: true, meta: { creator, packageName, version }, ...extra } as VarPackage;
};

let initialPackages: VarPackage[] = [];
let isScanDone = true;
let isGuest = false;
const scanPackages = vi.fn();
const cleanUp = vi.fn();

vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ isGuest }) }));
vi.mock('../layout/LibrarySwitcher', () => ({ LibrarySwitcher: () => null }));
vi.mock('../../hooks/useThumbnail', () => ({ useThumbnail: () => undefined }));
vi.mock('../../context/LibraryContext', () => ({ useLibraryContext: () => ({ activeLibraryPath: 'C:\\VaM', librarySettings: [], nameOf: () => 'VaM' }) }));
vi.mock('../../context/PackageContext', () => ({
    usePackageContext: () => {
        const [packages, setPackages] = useState(initialPackages);
        return { libraryPackages: packages, setPackages, loading: false, loadedLibraryPath: 'C:\\VaM', scanStages: { analyzing: { done: isScanDone } }, scanPackages };
    },
}));

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const renderScreen = (packages: VarPackage[], privacy = PRIVACY) => {
    initialPackages = packages;
    return render(<CleanupScreen privacy={privacy} />);
};

describe('CleanupScreen', () => {
    beforeEach(() => {
        localStorage.clear();
        isScanDone = true;
        isGuest = false;
        scanPackages.mockClear();
        cleanUp.mockReset().mockResolvedValue(undefined);
        (window as any).go = { main: { App: { CleanUpPackage: cleanUp } } };
    });
    afterEach(() => { delete (window as any).go; });

    it('deletes only after the review, naming what stays', async () => {
        renderScreen([makePackage('A.B.1.var'), makePackage('looks\\A.B.1.var')]);
        press('Review…');
        expect(cleanUp).not.toHaveBeenCalled();
        expect(screen.getByText(/Stays in: looks/)).toBeTruthy();

        press('Delete 1 file');

        await screen.findByText(/1 file moved to the Recycle Bin/);
        expect(cleanUp).toHaveBeenCalledExactlyOnceWith(LIBRARY, { filePath: `${LIBRARY}\\A.B.1.var`, kind: 'duplicate', size: 100, keeperPath: `${LIBRARY}\\looks\\A.B.1.var` });
        expect(scanPackages).toHaveBeenCalledOnce();
    });

    it('says why a file was left alone', async () => {
        cleanUp.mockRejectedValue('left alone: it can be read now');
        renderScreen([makePackage('A.B.1.var', { isCorrupt: true })]);
        press('Review…');
        press('Delete 1 file');
        const skipped = await screen.findByRole('region', { name: 'Left alone' });
        expect(within(skipped).getByText(/it can be read now/)).toBeTruthy();
        expect(screen.getByText('No file was deleted.')).toBeTruthy();
    });

    it('warns when no copy stays', () => {
        renderScreen([makePackage('A.B.1.var'), makePackage('looks\\A.B.1.var')]);
        fireEvent.click(screen.getByRole('checkbox', { name: /in looks/ }));
        expect(screen.getByText('No copy stays')).toBeTruthy();
        press('Review…');
        expect(screen.getByText(/1 package will have no copy left/)).toBeTruthy();
    });

    it('warns when the copy that stays has another file name', () => {
        const original = makePackage('A.B.1.var');
        renderScreen([original, makePackage('looks\\renamed.var', { meta: original.meta })]);
        fireEvent.click(screen.getByRole('checkbox', { name: /in Main folder/ }));
        press('Review…');
        expect(screen.getByText(/only be left under another file name/)).toBeTruthy();
    });

    it('suggests nothing until a scan has finished', () => {
        isScanDone = false;
        renderScreen([makePackage('A.B.1.var', { isCorrupt: true })]);
        expect(screen.queryByRole('button', { name: 'Review…' })).toBeNull();
        fireEvent.click(screen.getByText('Scan again'));
        expect(scanPackages).toHaveBeenCalledOnce();
    });

    it('offers nothing to guests', () => {
        isGuest = true;
        renderScreen([makePackage('A.B.1.var', { isCorrupt: true })]);
        expect(screen.queryByRole('button', { name: 'Review…' })).toBeNull();
    });

    it('remembers what should never be suggested, and can forget it', async () => {
        const packages = [makePackage('A.B.1.var', { isCorrupt: true })];
        const { unmount } = renderScreen(packages);
        press('Never suggest B');
        expect(screen.getByText('All tidy')).toBeTruthy();
        unmount();

        renderScreen(packages);
        expect(screen.getByText('All tidy')).toBeTruthy();
        press(/Suggest again/);
        await waitFor(() => expect(screen.getByRole('checkbox', { name: /Delete B/ })).toBeTruthy());
    });

    it('hides names in privacy mode', () => {
        renderScreen([makePackage('Someone.Secret.1.var', { isCorrupt: true })], { ...PRIVACY, censorThumbnails: true, hidePackageNames: true, hideCreatorNames: true });
        press('Review…');
        expect(document.body.innerHTML).not.toMatch(/Secret|Someone/);
    });
});
