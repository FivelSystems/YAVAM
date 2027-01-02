import clsx from 'clsx';
import { CloudOff, Moon } from 'lucide-react';
import { VarPackage } from '../../../../types';
import { packageProblem } from '../../details/packageProblem';
import { describeTakenDown } from '../../takenDownWords';
import { QUIET_STICKER, STICKER_SHAPE } from './cardShape';

/** What needs attention about a package, or that it is disabled or irreplaceable. Any other package has no sticker. */
export const CardSticker = ({ pkg, className }: { pkg: VarPackage; className?: string }) => {
    const problem = packageProblem(pkg);
    const takenDown = !problem && pkg.isEnabled ? pkg.takenDown : undefined;
    if (!problem && pkg.isEnabled && !takenDown) return null;
    const Icon = problem?.icon ?? (takenDown ? CloudOff : Moon);
    return (
        <span
            title={problem?.note ?? (takenDown && describeTakenDown(takenDown))}
            className={clsx(
                STICKER_SHAPE,
                problem ? clsx(problem.fillClassName, 'text-status-ink border-edge') : QUIET_STICKER,
                takenDown && '!border-star [&>svg]:text-star',
                className,
            )}
        >
            <Icon size={13} />
            {problem?.shortLabel ?? (takenDown ? 'Taken down' : 'Disabled')}
        </span>
    );
};
