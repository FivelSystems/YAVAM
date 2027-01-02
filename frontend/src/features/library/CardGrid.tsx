import { ReactNode } from 'react';
import { VarPackage } from '../../types';
import { Button } from '../../components/ui/Button';
import { useIsPhone } from '../../hooks/useIsPhone';
import { GRID_CLASS, gridColumns, LIST_CLASS } from './components/card/cardShape';
import PackageCard from './PackageCard';
import { PackageSearch, X } from 'lucide-react';
import { isHost } from '../../services/host';

interface CardGridProps {
    packages: VarPackage[];
    currentPath?: string;
    totalCount?: number;
    onContextMenu: (e: React.MouseEvent, pkg: VarPackage) => void;
    onSelect: (pkg: VarPackage, e?: React.MouseEvent) => void;
    onRate: (pkg: VarPackage, rating: number) => void;
    onToggleFavorite: (pkg: VarPackage, favorite: boolean) => void;
    onOpenActionSheet: (pkg: VarPackage) => void;
    onToggleEnabled?: (pkg: VarPackage) => void;
    onToggleSelected?: (pkg: VarPackage) => void;
    selectedPkgId?: string;
    selectedIds?: Set<string>;
    isSelecting?: boolean;
    viewMode: 'grid' | 'list';
    gridSize?: number;
    censorThumbnails?: boolean;
    blurAmount?: number;
    hidePackageNames?: boolean;
    hideCreatorNames?: boolean;
    highlightedRequest?: { id: string; ts: number } | null;
    /** True when a search/status/creator/etc. filter is currently narrowing the
     * list — lets the empty state offer an inline way out (#57). */
    isFiltered?: boolean;
    onClearFilters?: () => void;
    /** Takes the place of "No matching packages" where that would not be true. */
    unansweredPage?: ReactNode;
    isScanActive?: boolean;
}

const CardGrid = ({ packages, currentPath, totalCount, onContextMenu, onSelect, onRate, onToggleFavorite, onOpenActionSheet, onToggleEnabled, onToggleSelected, selectedPkgId, selectedIds, isSelecting = false, viewMode, gridSize = 150, censorThumbnails = false, blurAmount = 10, hidePackageNames = false, hideCreatorNames = false, highlightedRequest, isFiltered = false, onClearFilters, unansweredPage, isScanActive = false }: CardGridProps) => {
    const isPhone = useIsPhone();

    if (packages.length === 0) {
        if (totalCount === 0) {
            return (
                <div className="h-full flex flex-col items-center justify-center text-muted space-y-2 p-4 text-center">
                    <PackageSearch size={48} className="mb-4 opacity-50" />
                    <p className="font-display text-xl font-semibold text-content">No packages found.</p>
                    {!isHost() && <p className="text-sm max-w-md">This library is empty, or the computer that runs YAVAM has not read it yet.</p>}
                    {isHost() && <><p className="text-sm max-w-md">
                        We scanned <span className="text-soft font-mono bg-surface px-1 rounded break-all">{currentPath}</span>
                        <br />but found no .var files in this location.
                    </p>
                    <p className="text-xs text-muted mt-4">
                        Select a folder containing .var files (subfolders are scanned).
                    </p></>}
                </div>
            )
        }
        if (unansweredPage) return unansweredPage;
        return (
            <div className="h-full flex flex-col items-center justify-center text-muted gap-3">
                <p className="font-display text-xl font-semibold text-content">No matching packages.</p>
                <p className="text-sm">Try adjusting your filters or search query.</p>
                {isFiltered && onClearFilters && (
                    <Button variant="secondary" onClick={onClearFilters} icon={<X size={15} />}>Clear all filters</Button>
                )}
            </div>
        )
    }

    return (
        <div className="h-full">
            <div
                key={viewMode}
                className={viewMode === 'list' ? LIST_CLASS : GRID_CLASS}
                style={viewMode === 'grid' ? { gridTemplateColumns: gridColumns(isPhone, gridSize) } : undefined}
            >
                {packages.map((pkg) => (
                    // min-w-0: grid items default to min-width: auto, so unbreakable card
                    // content (long VaM filenames) would inflate a track past its minmax().
                    <div
                        key={pkg.filePath}
                        id={`pkg-${pkg.filePath}`}
                        className="min-w-0"
                    >
                        <PackageCard
                            pkg={pkg}
                            onContextMenu={onContextMenu}
                            onSelect={onSelect}
                            onRate={onRate}
                            onToggleFavorite={onToggleFavorite}
                            onOpenActionSheet={onOpenActionSheet}
                            onToggleEnabled={onToggleEnabled}
                            onToggleSelected={onToggleSelected}
                            isSelecting={isSelecting}
                            isSelected={selectedIds ? selectedIds.has(pkg.filePath) : pkg.filePath === selectedPkgId}
                            isAnchor={pkg.filePath === selectedPkgId}
                            viewMode={viewMode}
                            censorThumbnails={censorThumbnails}
                            blurAmount={blurAmount}
                            hidePackageNames={hidePackageNames}
                            hideCreatorNames={hideCreatorNames}
                            isHighlighted={highlightedRequest?.id === pkg.filePath}
                            startAnimationTs={highlightedRequest?.id === pkg.filePath ? highlightedRequest.ts : undefined}
                            isScanActive={isScanActive}
                        />
                    </div>
                ))}
            </div>
        </div>
    );

};

export default CardGrid;
