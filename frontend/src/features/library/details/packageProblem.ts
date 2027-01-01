import { AlertCircle, AlertTriangle, Copy, LucideIcon, Unlink } from 'lucide-react';
import { VarPackage } from '../../../types';

export type ProblemKind = 'corrupt' | 'missing' | 'duplicate' | 'obsolete';

export interface PackageProblem {
    kind: ProblemKind;
    label: string;
    note: string;
    icon: LucideIcon;
    className: string;
}

/** The most serious problem of a package. Disabled packages have problems too. */
export const packageProblem = (pkg: VarPackage): PackageProblem | null => {
    if (pkg.isCorrupt) {
        return { kind: 'corrupt', label: 'Corrupt', note: 'This file cannot be read, so VaM will not load it.', icon: AlertTriangle, className: 'border-danger text-danger' };
    }
    const missing = pkg.missingDeps?.length ?? 0;
    if (missing > 0) {
        const subject = missing === 1 ? '1 dependency is' : `${missing} dependencies are`;
        return { kind: 'missing', label: 'Missing dependencies', note: `${subject} missing, so parts of this package may not load.`, icon: Unlink, className: 'border-danger text-danger' };
    }
    if (pkg.isExactDuplicate) {
        return { kind: 'duplicate', label: 'Duplicate', note: 'This library has another identical copy of this package.', icon: Copy, className: 'border-duplicate text-duplicate' };
    }
    if (pkg.isDuplicate) {
        return { kind: 'obsolete', label: 'Obsolete', note: pkg.obsoletedBy || 'This library has a newer version of this package.', icon: AlertCircle, className: 'border-warning text-warning' };
    }
    return null;
};
