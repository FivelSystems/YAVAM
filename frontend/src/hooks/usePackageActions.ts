import { Dispatch, SetStateAction, useCallback, useMemo } from 'react';
import { ToastType } from '../components/ui/Toast';
import { hostApp, isHost, request } from '../services/host';
import { VarPackage } from '../types';
import { countOf } from '../utils/countOf';
import { describeBackendError } from '../utils/passwordRules';

interface PackageActionsParams {
    setPackages: Dispatch<SetStateAction<VarPackage[]>>;
    libraryOf: (filePath: string) => string;
    setSelectedIds: Dispatch<SetStateAction<Set<string>>>;
    setSelectedPackage: Dispatch<SetStateAction<VarPackage | null>>;
    addToast: (message: string, type?: ToastType) => string;
}

/** Resolves to the package's new path; rejects with the backend's own reason when it refuses the rename. */
const requestToggle = async (filePath: string, enable: boolean, libraryPath: string): Promise<string> =>
    (isHost()
        ? hostApp().TogglePackage(filePath, enable, libraryPath, false)
        : (await request<{ newPath: string }>('/api/toggle', { filePath, enable, merge: false, libraryPath })).newPath);

/** Ratings and favourites belong to every version and copy of a package. */
const familyOf = ({ meta }: VarPackage) => `${meta.creator}.${meta.packageName}`.toLowerCase();

export const usePackageActions = ({ setPackages, libraryOf, setSelectedIds, setSelectedPackage, addToast }: PackageActionsParams) => {
    const attempt = useCallback(async (run: () => Promise<unknown>, problem: string, success?: string) => {
        try {
            await run();
            if (success) addToast(success, 'success');
        } catch (error) {
            addToast(`${problem}: ${describeBackendError(error)}`, 'error');
        }
    }, [addToast]);

    const togglePackage = useCallback((pkg: VarPackage) => attempt(async () => {
        const isEnabled = !pkg.isEnabled;
        const newPath = await requestToggle(pkg.filePath, isEnabled, libraryOf(pkg.filePath));
        // Switching renames the file, and both the list and the selection identify packages by path.
        const follow = (other: VarPackage) => (other.filePath === pkg.filePath ? { ...other, isEnabled, filePath: newPath } : other);
        setPackages(previous => previous.map(follow));
        setSelectedIds(previous => (previous.has(pkg.filePath) ? new Set([...previous].map(id => (id === pkg.filePath ? newPath : id))) : previous));
        setSelectedPackage(previous => previous && follow(previous));
    }, `The package was not ${pkg.isEnabled ? 'disabled' : 'enabled'}`, pkg.isEnabled ? 'Package disabled' : 'Package enabled'),
    [attempt, libraryOf, setPackages, setSelectedIds, setSelectedPackage]);

    const handleOpenFolder = useCallback((pkg: VarPackage) =>
        attempt(() => hostApp().OpenFolderInExplorer(pkg.filePath), 'The folder was not opened'), [attempt]);
    const handleCopyPath = useCallback((pkg: VarPackage) =>
        attempt(async () => navigator.clipboard.writeText(pkg.filePath), 'The path was not copied', 'Path copied'), [attempt]);
    const handleCopyFiles = useCallback((pkgs: VarPackage[]) =>
        attempt(() => hostApp().CopyFilesToClipboard(pkgs.map(({ filePath }) => filePath)), 'Nothing was copied', `${countOf(pkgs.length, 'file')} copied`), [attempt]);
    const handleCutFile = useCallback((pkg: VarPackage) =>
        attempt(() => hostApp().CutFileToClipboard(pkg.filePath), 'The file was not cut', 'File cut. Paste it where you want it'), [attempt]);

    const saveForFamily = useCallback((pkg: VarPackage, change: Partial<VarPackage>, before: Partial<VarPackage>, save: (family: string) => Promise<unknown>) => {
        const family = familyOf(pkg);
        const patch = (values: Partial<VarPackage>) => setPackages(previous => previous.map(other => (familyOf(other) === family ? { ...other, ...values } : other)));
        patch(change);
        return attempt(() => save(family).catch(error => {
            patch(before);
            throw error;
        }), 'This was not saved');
    }, [attempt, setPackages]);

    /** Takes the wanted value instead of flipping the current one, so repeated clicks in an open menu stay correct. */
    const setPackageRating = useCallback((pkg: VarPackage, rating: number) => saveForFamily(pkg, { rating }, { rating: pkg.rating ?? 0 }, family =>
        (isHost() ? hostApp().SetPackageRating(family, rating) : request('/api/package-rating', { family, rating }))), [saveForFamily]);
    const setPackageFavorite = useCallback((pkg: VarPackage, favorite: boolean) => saveForFamily(pkg, { isFavorite: favorite }, { isFavorite: !!pkg.isFavorite }, family =>
        (isHost() ? hostApp().SetPackageFavorite(family, favorite) : request('/api/package-favorite', { family, favorite }))), [saveForFamily]);

    return useMemo(
        () => ({ togglePackage, handleOpenFolder, handleCopyPath, handleCopyFiles, handleCutFile, setPackageRating, setPackageFavorite }),
        [togglePackage, handleOpenFolder, handleCopyPath, handleCopyFiles, handleCutFile, setPackageRating, setPackageFavorite],
    );
};
