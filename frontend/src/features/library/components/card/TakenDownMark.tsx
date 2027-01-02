import { CloudOff } from 'lucide-react';
import { VarPackage } from '../../../../types';
import { packageProblem } from '../../details/packageProblem';
import { describeTakenDown } from '../../takenDownWords';

/** Beside the name, for packages whose sticker already says something else. */
export const TakenDownMark = ({ pkg }: { pkg: VarPackage }) => {
    if (!pkg.takenDown || pkg.isCorrupt || (pkg.isEnabled && !packageProblem(pkg))) return null;
    return (
        <span role="img" aria-label="Taken down" title={`Taken down. ${describeTakenDown(pkg.takenDown)}`} className="shrink-0 text-star">
            <CloudOff size={14} />
        </span>
    );
};
