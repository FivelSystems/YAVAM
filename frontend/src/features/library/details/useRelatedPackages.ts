import { useEffect, useMemo, useState } from 'react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { DependencyLocation, VarPackage } from '../../../types';
import { locateDependencies } from '../../../services/dependencies';
import { findDependency, isBuiltinDependency } from '../../../utils/dependency';
import { useAuth } from '../../auth/AuthContext';
import { DependencyGroupItem } from '../components/DependencyGroup';
import { findPackageByFamily } from '../utils';

const uniqueFamilies = (families: string[]) => {
    const seen = new Set<string>();
    return families.filter(family => {
        const key = family.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

const localItem = (pkg: VarPackage): DependencyGroupItem => ({ pkg, targetId: pkg.filePath });

/** Where the packages are that the open library lacks. Null while that is being asked, or if this device may not ask. */
type Locations = Record<string, DependencyLocation> | null;

const absentItem = (id: string, nameOf: (path: string) => string, locations: Locations): DependencyGroupItem => {
    const location = locations?.[id];
    return {
        missingId: id,
        targetId: id,
        isNowhere: locations !== null && !location?.found,
        external: location?.found ? { libraryLabel: nameOf(location.libraryPath), isEnabled: location.isEnabled } : undefined,
    };
};

/**
 * The package's direct dependencies, in declared order, and the packages that use it. Each one is
 * resolved in the package's own library first, and then in the other libraries.
 */
export const useRelatedPackages = (pkg: VarPackage, shownPackages: VarPackage[]) => {
    const { isMixed, libraryOf, nameOf } = useLibraryContext();
    const { isGuest } = useAuth();
    const packages = useMemo(() => {
        if (!isMixed) return shownPackages;
        const ownLibrary = libraryOf(pkg.filePath);
        return shownPackages.filter(other => libraryOf(other.filePath) === ownLibrary);
    }, [pkg.filePath, shownPackages, isMixed, libraryOf]);
    const [locations, setLocations] = useState<Locations>(null);

    const dependencies = useMemo(() => Object.keys(pkg.meta?.dependencies ?? {})
        .filter(id => !isBuiltinDependency(id))
        .map(id => ({ id, pkg: findDependency(id, packages) })), [pkg, packages]);
    const dependents = useMemo(() => uniqueFamilies(pkg.referencedBy ?? [])
        .map(id => ({ id, pkg: findPackageByFamily(packages, id) })), [pkg, packages]);

    const absentIds = useMemo(
        () => [...new Set([...dependencies, ...dependents].filter(related => !related.pkg).map(related => related.id))],
        [dependencies, dependents]
    );

    useEffect(() => {
        setLocations(null);
        if (isGuest || absentIds.length === 0) return;
        let isActive = true;
        locateDependencies(absentIds)
            .then(found => { if (isActive) setLocations(found); })
            .catch(() => { /* It then says only what is known: not in this library. */ });
        return () => { isActive = false; };
    }, [absentIds, isGuest]);

    return useMemo(() => {
        const toItem = (related: { id: string; pkg?: VarPackage }) =>
            related.pkg ? localItem(related.pkg) : absentItem(related.id, nameOf, locations);
        return { dependencies: dependencies.map(toItem), dependents: dependents.map(toItem) };
    }, [dependencies, dependents, locations, nameOf]);
};
