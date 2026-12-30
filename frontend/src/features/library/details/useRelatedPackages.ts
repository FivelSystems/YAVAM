import { useEffect, useMemo, useState } from 'react';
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

const absentItem = (id: string, location?: DependencyLocation): DependencyGroupItem => ({
    missingId: id,
    targetId: id,
    external: location?.found ? { libraryLabel: location.libraryLabel, isEnabled: location.isEnabled } : undefined,
});

/**
 * The package's direct dependencies, in declared order, and the packages that use it. Each one is
 * resolved in the open library first and, on desktop, in the other libraries.
 */
export const useRelatedPackages = (pkg: VarPackage, packages: VarPackage[]) => {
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
            related.pkg ? localItem(related.pkg) : absentItem(related.id, locations[related.id]);
        return { dependencies: dependencies.map(toItem), dependents: dependents.map(toItem) };
    }, [dependencies, dependents, locations]);
};
