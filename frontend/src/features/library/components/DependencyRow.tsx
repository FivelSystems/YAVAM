import clsx from 'clsx';
import { FolderInput } from 'lucide-react';
import { VarPackage } from '../../../types';
import { PACKAGE_STATUS } from '../../../constants';
import { getPackageStatus } from '../utils';
import type { DependencyGroupItem } from './DependencyGroup';
import { PackageThumbnail } from './PackageThumbnail';
import { packageNameParts } from './packageNameParts';

export interface RowPrivacy {
    censorThumbnails: boolean;
    blurAmount: number;
    hidePackageNames: boolean;
    hideCreatorNames: boolean;
}

interface DependencyRowProps {
    item: DependencyGroupItem;
    privacy: RowPrivacy;
    onClick: () => void;
    onContextMenu?: (pkg: VarPackage, e: React.MouseEvent) => void;
}

const STATUS_LABELS: Partial<Record<string, { label: string; className: string }>> = {
    [PACKAGE_STATUS.CORRUPT]: { label: 'Corrupt', className: 'text-danger' },
    [PACKAGE_STATUS.DUPLICATE]: { label: 'Duplicate', className: 'text-duplicate' },
    [PACKAGE_STATUS.OBSOLETE]: { label: 'Obsolete', className: 'text-warning' },
    [PACKAGE_STATUS.DISABLED]: { label: 'Disabled', className: 'text-muted' },
};

const RowStatus = ({ item }: { item: DependencyGroupItem }) => {
    if (item.external) {
        return (
            <span className="max-w-[45%] flex items-center gap-1 text-accent-text">
                <FolderInput size={12} className="shrink-0" />
                <span className="truncate">{item.external.libraryLabel}</span>
                {!item.external.isEnabled && <span className="text-muted">Disabled</span>}
            </span>
        );
    }
    if (!item.pkg) {
        // Only the desktop app can look into the other libraries.
        return window.go ? <span className="text-danger font-medium">Missing</span> : <span className="text-danger font-medium">Not in this library</span>;
    }
    const status = STATUS_LABELS[getPackageStatus(item.pkg)];
    return status ? <span className={status.className}>{status.label}</span> : null;
};

/** One related package. A healthy one shows no status; only what needs attention does. */
export const DependencyRow = ({ item, privacy, onClick, onContextMenu }: DependencyRowProps) => {
    const { pkg, missingId } = item;
    const { name, creator, version } = packageNameParts(item);
    const isNameHidden = privacy.hidePackageNames || privacy.hideCreatorNames;

    return (
        <button
            onClick={onClick}
            onContextMenu={onContextMenu && pkg ? e => { e.preventDefault(); onContextMenu(pkg, e); } : undefined}
            title={isNameHidden ? undefined : missingId ?? pkg?.fileName}
            className="w-full min-h-[52px] px-1.5 -mx-1.5 box-content flex items-center gap-3 rounded-lg text-left hover:bg-content/10 transition-colors"
        >
            <PackageThumbnail pkg={pkg} privacy={privacy} className="w-[42px] h-[42px] shrink-0 rounded-md" />
            <span className="flex-1 min-w-0">
                <span className={clsx('block truncate font-display text-[15px] leading-5 text-content', privacy.hidePackageNames && 'opacity-0 select-none')}>{name}</span>
                <span className="block truncate text-xs text-muted">
                    <span className={clsx(privacy.hideCreatorNames && 'opacity-0 select-none')}>{creator}</span>
                    {version && ` · ${/^\d/.test(version) ? `v${version}` : version}`}
                </span>
            </span>
            <span className="contents text-xs"><RowStatus item={item} /></span>
        </button>
    );
};
