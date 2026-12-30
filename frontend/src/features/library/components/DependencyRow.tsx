import { useRef } from 'react';
import clsx from 'clsx';
import { Box, FolderInput } from 'lucide-react';
import { VarPackage } from '../../../types';
import { PACKAGE_STATUS } from '../../../constants';
import { useInViewport } from '../../../hooks/useInViewport';
import { useThumbnail } from '../../../hooks/useThumbnail';
import { getBlurStyle, getPackageStatus } from '../utils';
import type { DependencyGroupItem } from './DependencyGroup';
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
    [PACKAGE_STATUS.CORRUPT]: { label: 'Corrupt', className: 'text-red-400' },
    [PACKAGE_STATUS.DUPLICATE]: { label: 'Duplicate', className: 'text-purple-400' },
    [PACKAGE_STATUS.OBSOLETE]: { label: 'Obsolete', className: 'text-yellow-400' },
    [PACKAGE_STATUS.DISABLED]: { label: 'Disabled', className: 'text-gray-500' },
};

const RowThumbnail = ({ pkg, privacy }: { pkg?: VarPackage; privacy: RowPrivacy }) => {
    const ref = useRef<HTMLSpanElement>(null);
    const isVisible = useInViewport(ref, Boolean(pkg?.hasThumbnail));
    const source = useThumbnail(isVisible && pkg ? pkg : null);
    return (
        <span ref={ref} className="w-10 h-10 shrink-0 rounded-md overflow-hidden bg-gray-950 grid place-items-center text-gray-700">
            {source ? <img src={source} alt="" style={getBlurStyle(privacy.censorThumbnails, privacy.blurAmount)} className="w-full h-full object-cover" /> : <Box size={16} />}
        </span>
    );
};

const RowStatus = ({ item }: { item: DependencyGroupItem }) => {
    if (item.external) {
        return (
            <span className="max-w-[45%] flex items-center gap-1 text-blue-300">
                <FolderInput size={12} className="shrink-0" />
                <span className="truncate">{item.external.libraryLabel}</span>
                {!item.external.isEnabled && <span className="text-gray-500">Disabled</span>}
            </span>
        );
    }
    if (!item.pkg) {
        // Only the desktop app can look into the other libraries.
        return window.go ? <span className="text-red-400 font-medium">Missing</span> : <span className="text-red-400 font-medium">Not in this library</span>;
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
            className="w-full min-h-[3rem] px-1.5 -mx-1.5 box-content flex items-center gap-3 rounded-lg text-left hover:bg-gray-800 transition-colors"
        >
            <RowThumbnail pkg={pkg} privacy={privacy} />
            <span className="flex-1 min-w-0">
                <span className={clsx('block truncate text-sm text-gray-200', privacy.hidePackageNames && 'opacity-0 select-none')}>{name}</span>
                <span className="block truncate text-xs text-gray-500">
                    <span className={clsx(privacy.hideCreatorNames && 'opacity-0 select-none')}>{creator}</span>
                    {version && ` · ${/^\d/.test(version) ? `v${version}` : version}`}
                </span>
            </span>
            <span className="contents text-xs"><RowStatus item={item} /></span>
        </button>
    );
};
