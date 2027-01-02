import { FolderInput } from 'lucide-react';
import { VarPackage } from '../../../types';
import { PACKAGE_STATUS } from '../../../constants';
import { getPackageStatus } from '../utils';
import type { DependencyGroupItem } from './DependencyGroup';
import { PackageThumbnail } from './PackageThumbnail';
import { packageNameParts } from './packageNameParts';
import { RELATION_PICTURE, RelationRow, RowPrivacy } from './RelationRow';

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
    return (
        <RelationRow
            picture={<PackageThumbnail pkg={pkg} privacy={privacy} className={RELATION_PICTURE} />}
            name={name}
            creator={creator}
            version={version}
            title={missingId ?? pkg?.fileName}
            status={<RowStatus item={item} />}
            privacy={privacy}
            onClick={onClick}
            onContextMenu={onContextMenu && pkg ? e => { e.preventDefault(); onContextMenu(pkg, e); } : undefined}
        />
    );
};
