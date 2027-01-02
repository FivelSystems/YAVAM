import { VarPackage } from '../types';

/** The family ("creator.name") and the version a dependency asks for: a number, "latest" or "min3". As in `utils.SplitDependency`. */
export const splitDependency = (id: string): { family: string; wanted: string } => {
    const declared = id.trim().toLowerCase();
    const dot = declared.lastIndexOf('.');
    return dot > 0 ? { family: declared.slice(0, dot), wanted: declared.slice(dot + 1) } : { family: declared, wanted: '' };
};

/** Ships with Virt-A-Mate and never counts as missing. As in `utils.IsBuiltinDependency`. */
export const isBuiltinDependency = (id: string): boolean => /^(everlaster\.core\.latest$|system\.|vam\.core\.)/.test(id.trim().toLowerCase());

/** As in `utils.VersionFits`. */
export const versionFits = (version: number, wanted: string): boolean => {
    const [, isMinimum, number] = wanted.match(/^(min)?(\d+)$/) ?? [];
    if (!number) return true;
    return isMinimum ? version >= Number(number) : version === Number(number);
};

const familyOf = ({ meta }: VarPackage) => `${meta?.creator ?? ''}.${meta?.packageName ?? ''}`.toLowerCase();
const versionOf = ({ meta }: VarPackage) => parseInt(meta?.version, 10) || 0;

/**
 * What satisfies a dependency among the packages, chosen like the backend does when it plans: the newest readable
 * copy that fits, or else the newest of another version, because Virt-A-Mate tries that one as well.
 */
export const findDependency = (id: string, packages: VarPackage[]): VarPackage | undefined => {
    const { family, wanted } = splitDependency(id);
    const fits = (pkg: VarPackage) => Number(versionFits(versionOf(pkg), wanted));
    const copies = packages.filter(pkg => !pkg.isCorrupt && familyOf(pkg) === family);
    return copies.sort((a, b) => fits(b) - fits(a) || versionOf(b) - versionOf(a) || Number(b.isEnabled) - Number(a.isEnabled))[0];
};
