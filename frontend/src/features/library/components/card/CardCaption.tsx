import { ReactNode } from 'react';
import clsx from 'clsx';
import { VarPackage } from '../../../../types';

export type CaptionedPackage = Pick<VarPackage, 'fileName' | 'libraryName'> & { meta: Pick<VarPackage['meta'], 'packageName' | 'creator' | 'version'> };

interface CardCaptionProps {
    /** Without it the space is kept and nothing is written. */
    pkg?: CaptionedPackage;
    hidePackageNames: boolean;
    hideCreatorNames: boolean;
    children?: ReactNode;
}

const HIDDEN_TEXT = 'opacity-0 select-none';

/** Name, creator and version under a picture. Cards and their skeletons share it, so they are equally tall. */
export const CardCaption = ({ pkg, hidePackageNames, hideCreatorNames, children }: CardCaptionProps) => (
    <div className="h-[49px] pt-2 px-1 text-center">
        {pkg && (
            <>
                <div className="flex items-center justify-center gap-1.5">
                    <h3 className={clsx('min-w-0 truncate text-[15px] leading-[21px] font-medium text-content', hidePackageNames && HIDDEN_TEXT)}>
                        {pkg.meta.packageName || pkg.fileName}
                    </h3>
                    {children}
                </div>
                <div className="flex items-center justify-center gap-1.5 text-[13px] leading-[18px] text-soft">
                    <span className={clsx('min-w-0 truncate', hideCreatorNames && HIDDEN_TEXT)}>{pkg.meta.creator || 'Unknown'}</span>
                    <span className="shrink-0 text-muted">v{pkg.meta.version || '1'}</span>
                    {pkg.libraryName && <span title={`In ${pkg.libraryName}`} className="min-w-0 max-w-[40%] truncate text-accent-text">{pkg.libraryName}</span>}
                </div>
            </>
        )}
    </div>
);
