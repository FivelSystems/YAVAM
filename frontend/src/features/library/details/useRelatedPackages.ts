import { useEffect, useMemo, useState } from 'react';
import { useLibraryContext } from '../../../context/LibraryContext';
import { DependencyLocation, VarPackage } from '../../../types';
import { resolveDependency } from '../../../utils/dependency';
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

const absentItem = (id: string, nameOf: (path: string) => string, location?: DependencyLocation): DependencyGroupItem => ({
    missingId: id,
    targetId: id,
    external: location?.found ? { libraryLabel: nameOf(location.libraryPath), isEnabled: location.isEnabled } : undefined,
});

/**
 * The package's direct dependencies, in declared order, and the packages that use it. Each one is
 * resolved in the package's own library first and, on desktop, in the other libraries.
 */
export const useRelatedPackages = (pkg: VarPackage, shownPackages: VarPackage[]) => {
    const { isMixed, libraryOf, nameOf } = useLibraryContext();
    const packages = useMemo(() => {
        if (!isMixed) return shownPackages;
        const ownLibrary = libraryOf(pkg.filePath);
        return shownPackages.filter(other => libraryOf(other.filePath) === ownLibrary);
    }, [pkg.filePath, shownPackages, isMixed, libraryOf]);
    const [locations, setLocations] = useState<Record<string, DependencyLocation>>({});

    const dependencies = useMemo(() => Object.keys(pkg.meta?.dependencies ?? {})
        .map(id => ({ id, ...resolveDependency(id, packages) }))
        .filter(dependency => dependency.status !== 'system'), [pkg, packages]);
    const dependents = useMemo(() => uniqueFamilies(pkg.referencedBy ?? [])
        .map(id => ({ id, pkg: findPackageByFamily(packages, id) })), [pkg, packages]);

    const absentIds = useMemo(
        () => [...new Set([...dependencies, ...dependents].filter(related => !related.pkg).map(related => related.id))],
        [dependencies, dependents]
    );

    useEffect(() => {
        if (!window.go || absentIds.length === 0) {
            setLocations({});
            return;
        }
        let isActive = true;
        window.go.main.App.LocateDependencies(absentIds)
            .then((found: Record<string, DependencyLocation>) => { if (isActive) setLocations(found ?? {}); })
            .catch(() => { if (isActive) setLocations({}); });
        return () => { isActive = false; };
    }, [absentIds]);

    return useMemo(() => {
        const toItem = (related: { id: string; pkg?: VarPackage }) =>
            related.pkg ? localItem(related.pkg) : absentItem(related.id, nameOf, locations[related.id]);
        return { dependencies: dependencies.map(toItem), dependents: dependents.map(toItem) };
    }, [dependencies, dependents, locations, nameOf]);
};
