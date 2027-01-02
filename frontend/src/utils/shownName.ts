import { VarPackage } from '../types';

export interface NamePrivacy {
    hidePackageNames: boolean;
    hideCreatorNames: boolean;
}

/** The package's name, unless privacy mode hides it. */
export const shownName = (pkg: VarPackage, { hidePackageNames }: NamePrivacy) =>
    hidePackageNames ? 'Hidden name' : pkg.meta.packageName || pkg.fileName;

/** A file name holds both the creator and the package name. */
export const shownFileName = (fileName: string, { hidePackageNames, hideCreatorNames }: NamePrivacy) =>
    hidePackageNames || hideCreatorNames ? 'Hidden name' : fileName;
