import { VarPackage } from '../../../types';

const VERSION = /^(\d+|latest|min\d+)$/i;

/** Name, creator and version of a package, or of an id such as `Creator.Name.latest` or `creator.name`. */
export const packageNameParts = ({ pkg, missingId = '' }: { pkg?: VarPackage; missingId?: string }) => {
    if (pkg) return { name: pkg.meta.packageName || pkg.fileName, creator: pkg.meta.creator ?? '', version: pkg.meta.version ?? '' };

    const [creator, ...rest] = missingId.split('.');
    if (rest.length === 0) return { name: missingId, creator: '', version: '' };
    const version = rest.length > 1 && VERSION.test(rest[rest.length - 1]) ? rest.pop()! : '';
    return { name: rest.join('.'), creator, version };
};
