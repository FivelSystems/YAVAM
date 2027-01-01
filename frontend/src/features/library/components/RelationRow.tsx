import { ReactNode } from 'react';
import clsx from 'clsx';

export interface RowPrivacy {
    censorThumbnails: boolean;
    blurAmount: number;
    hidePackageNames: boolean;
    hideCreatorNames: boolean;
}

export const RELATION_PICTURE = 'w-[42px] h-[42px] shrink-0 rounded-md';

interface RelationRowProps {
    picture: ReactNode;
    name: string;
    creator: string;
    version?: string;
    title?: string;
    /** What is worth knowing about it, at the end of the row. */
    status?: ReactNode;
    privacy: RowPrivacy;
    /** Without it the row only tells something. */
    onClick?: () => void;
    onContextMenu?: (e: React.MouseEvent) => void;
}

/** One package that has to do with another one. */
export const RelationRow = ({ picture, name, creator, version, title, status, privacy, onClick, onContextMenu }: RelationRowProps) => {
    const Row = onClick ? 'button' : 'div';
    return (
        <Row
            onClick={onClick}
            onContextMenu={onContextMenu}
            title={privacy.hidePackageNames || privacy.hideCreatorNames ? undefined : title}
            className={clsx('w-full min-h-[52px] px-1.5 -mx-1.5 box-content flex items-center gap-3 rounded-lg text-left', onClick && 'hover:bg-content/10 transition-colors')}
        >
            {picture}
            <span className="flex-1 min-w-0">
                <span className={clsx('block truncate font-display text-[15px] leading-5 text-content', privacy.hidePackageNames && 'opacity-0 select-none')}>{name}</span>
                <span className="block truncate text-xs text-muted">
                    <span className={clsx(privacy.hideCreatorNames && 'opacity-0 select-none')}>{creator}</span>
                    {version && ` · ${/^\d/.test(version) ? `v${version}` : version}`}
                </span>
            </span>
            <span className="contents text-xs">{status}</span>
        </Row>
    );
};
