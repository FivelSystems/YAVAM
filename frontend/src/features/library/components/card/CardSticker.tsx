import clsx from 'clsx';
import { Moon } from 'lucide-react';
import { VarPackage } from '../../../../types';
import { packageProblem } from '../../details/packageProblem';

/** What needs attention about a package, or that it is disabled. A healthy package has no sticker. */
export const CardSticker = ({ pkg, className }: { pkg: VarPackage; className?: string }) => {
    const problem = packageProblem(pkg);
    if (!problem && pkg.isEnabled) return null;
    const Icon = problem?.icon ?? Moon;
    return (
        <span
            title={problem?.note}
            className={clsx(
                'inline-flex items-center gap-1 rounded-lg font-display font-semibold leading-none whitespace-nowrap shadow-sticker transition-transform duration-300 ease-spring',
                problem ? clsx(problem.fillClassName, 'text-status-ink border-edge') : 'bg-float text-content border-soft',
                className,
            )}
        >
            <Icon size={13} />
            {problem?.shortLabel ?? 'Disabled'}
        </span>
    );
};
