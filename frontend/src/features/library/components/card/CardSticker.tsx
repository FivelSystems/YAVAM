import clsx from 'clsx';
import { Moon } from 'lucide-react';
import { VarPackage } from '../../../../types';
import { packageProblem } from '../../details/packageProblem';
import { QUIET_STICKER, STICKER_SHAPE } from './cardShape';

/** What needs attention about a package, or that it is disabled. A healthy package has no sticker. */
export const CardSticker = ({ pkg, className }: { pkg: VarPackage; className?: string }) => {
    const problem = packageProblem(pkg);
    if (!problem && pkg.isEnabled) return null;
    const Icon = problem?.icon ?? Moon;
    return (
        <span
            title={problem?.note}
            className={clsx(
                STICKER_SHAPE,
                problem ? clsx(problem.fillClassName, 'text-status-ink border-edge') : QUIET_STICKER,
                className,
            )}
        >
            <Icon size={13} />
            {problem?.shortLabel ?? 'Disabled'}
        </span>
    );
};
