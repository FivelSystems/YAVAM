import { useFilterContext } from '../context/FilterContext';
import { useLibraryContext } from '../context/LibraryContext';
import { useLibraryKeybind } from '../context/ScreenContext';
import { useSelectionContext } from '../context/SelectionContext';

/** The key that opens a random package of the current results and shows it in the grid. */
export const useRandomPackage = () => {
    const { filteredPkgs, locatePackage } = useFilterContext();
    const { activeLibraryPath } = useLibraryContext();
    const { openPackage } = useSelectionContext();

    useLibraryKeybind('random_pkg', () => {
        if (filteredPkgs.length === 0) return;
        const pkg = filteredPkgs[Math.floor(Math.random() * filteredPkgs.length)];
        openPackage(pkg);
        locatePackage(pkg.filePath, activeLibraryPath);
    }, [filteredPkgs, locatePackage, activeLibraryPath, openPackage]);
};
