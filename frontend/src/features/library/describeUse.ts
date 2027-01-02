import { Usage } from '../../services/usage';
import { VarPackage } from '../../types';
import { listed } from '../../utils/listed';

interface KnownUse extends Pick<Usage, 'unreadIn' | 'isOwnChecked'> {
    usageGap: Usage['gap'];
}

/** Said about a package that no other package is known to depend on. */
export const describeUse = ({ isRemovable, isUsedByOwnFiles, isCorrupt }: VarPackage, { usageGap, unreadIn, isOwnChecked }: KnownUse, nameOf: (library: string) => string): string => {
    if (usageGap === 'libraries') {
        const where = unreadIn.length > 0 ? listed(unreadIn.map(nameOf)) : 'Another library';
        return `No package depends on it so far. ${where} ${unreadIn.length > 1 ? 'are' : 'is'} not fully read yet, so YAVAM can’t say if it is unused.`;
    }
    if (usageGap || !isRemovable || isUsedByOwnFiles || isCorrupt) return 'No package depends on it.';
    return isOwnChecked
        ? 'Unused. No package and none of your own files needs it, in any library.'
        : 'Unused. No package in any library depends on it. Your own files are not checked.';
};
