import { describeScanProblem } from '../../utils/scanProgress';
import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { VarPackage, DependencyLocation } from '../../types';
import CardGrid from '../library/CardGrid';
import { SelectionBar } from '../library/SelectionBar';
import { TakenDownGapPage } from '../library/TakenDownGapPage';
import { UnusedGapPage } from '../library/UnusedGapPage';
import { Pagination } from '../../components/common/Pagination';
import { PackageDetailsPanel } from '../library/details/PackageDetailsPanel';
import { ScanHoldNotice, ScanPendingNotice } from '../library/ScanGridNotices';
import { ErrorBanner, LoadingNotice } from '../library/LibraryStatusNotices';
import { usePackageContext } from '../../context/PackageContext';
import { useFilterContext } from '../../context/FilterContext';
import { useSelectionContext } from '../../context/SelectionContext';
import { useLibraryContext } from '../../context/LibraryContext';
import { useActionContext } from '../../context/ActionContext';
import { useToasts } from '../../context/ToastContext';
import { useIsPhone } from '../../hooks/useIsPhone';
import { hasToken, toggleToken } from '../../utils/search';
import { isSamePath, normalizePath } from '../../utils/normalizePath';

interface PackageLayoutProps {
    // View State (Dashboard controlled)
    viewMode: 'grid' | 'list';
    gridSize: number;

    // Locating
    highlightedRequest?: { id: string; ts: number } | null;
    onLocatePackage: (pkg: VarPackage) => void;
    scrollContainerRef: React.RefObject<HTMLDivElement>;

    // Privacy
    censorThumbnails: boolean;
    blurAmount: number;
    hidePackageNames: boolean;
    hideCreatorNames: boolean;
}

export const PackageLayout: React.FC<PackageLayoutProps> = ({
    viewMode, gridSize,
    highlightedRequest, onLocatePackage, scrollContainerRef,
    censorThumbnails, blurAmount, hidePackageNames, hideCreatorNames
}) => {
    // Context Consumption
    const { packages, loadedLibraryPath, scanError, loading: isScanActive, scanSlots, scanStages, scanPackages, cancelScan } = usePackageContext();
    const {
        filteredPkgs, pendingCount, currentPage, itemsPerPage, goToPage, locatePackage,
        searchQuery, setSearchQuery, clearFilters, unanswered
    } = useFilterContext();
    const {
        selectedIds, selectedPackage, openPackage, clearSelection,
        isDetailsPanelOpen,
        isSelecting, toggleSelected, handlePackageClick, handleContextMenu, handleLongPress, setContextMenu, navigate
    } = useSelectionContext();
    const {
        activeLibraryPath, openLibrary, hostLibrariesLoaded,
        libraryLoadFailed, reloadHostLibraries, nameOf, libraryOf, isMixed
    } = useLibraryContext();
    const { setPackageRating, setPackageFavorite, togglePackage } = useActionContext();
    const { addToast } = useToasts();

    const isPhone = useIsPhone();

    const showPanelMenu = React.useCallback((pkg: VarPackage, position: { x: number; y: number }) => {
        setContextMenu({ open: true, ...position, pkg, mode: isPhone ? 'sheet' : 'anchored' });
    }, [setContextMenu, isPhone]);

    const toggleEnabled = React.useCallback((pkg: VarPackage) => { togglePackage(pkg); }, [togglePackage]);

    React.useEffect(() => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTo({ top: 0, behavior: 'auto' });
        }
    }, [currentPage, scrollContainerRef]);

    React.useEffect(() => {
        if (!highlightedRequest || !scrollContainerRef.current) return;

        const el = document.getElementById(`pkg-${highlightedRequest.id}`);
        if (el) {
            window.requestAnimationFrame(() => {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
        }
    }, [highlightedRequest, scrollContainerRef]);

    // Jump to whichever library holds `id`, then locate it there once it loads.
    // Resolves by family, so it lands on the best available version; when an exact
    // version was requested and differs, the toast says so. Shared by the
    // dependency-panel clicks and the sidebar title lookup.
    const jumpAcrossLibraries = (id: string, displayName: string, expectedVersion?: string) => {
        if (!window.go) {
            addToast(`Package not found in library: ${displayName}`, "error");
            return;
        }
        window.go.main.App.LocateDependencies([id])
            .then((map: Record<string, DependencyLocation>) => {
                const loc = map[id];
                if (!loc || !loc.found) {
                    addToast(`Not found in any library: ${displayName}`, "error");
                    return;
                }
                if (isSamePath(loc.libraryPath, activeLibraryPath)) {
                    addToast(`Package not found in library: ${displayName}`, "error");
                    return;
                }
                locatePackage(loc.filePath, loc.libraryPath);
                openLibrary(loc.libraryPath);
                const versionNote = expectedVersion && (loc.version || "").toLowerCase() !== expectedVersion.toLowerCase()
                    ? ` — exact version not found, showing v${loc.version}`
                    : "";
                addToast(`Switching to “${nameOf(loc.libraryPath)}” for ${loc.packageName || displayName}${versionNote}`, "info");
            })
            .catch(() => addToast(`Package not found: ${displayName}`, "error"));
    };

    // True lookup for the sidebar title: locate in the current library if present,
    // otherwise jump to the library that actually holds it. Fixes clicking the
    // title of a stale selection (from a previously-open library) navigating to a
    // page that has nothing.
    const handleLocate = (target: VarPackage) => {
        const targetId = `${target.meta.creator}.${target.meta.packageName}.${target.meta.version}`.toLowerCase();
        const inLibrary = packages.find(p =>
            isSamePath(p.filePath, target.filePath) ||
            `${p.meta.creator}.${p.meta.packageName}.${p.meta.version}`.toLowerCase() === targetId
        );
        if (inLibrary) {
            onLocatePackage(inLibrary);
            return;
        }
        jumpAcrossLibraries(targetId, target.meta.packageName || target.fileName);
    };

    const handleDependencyClick = (depId: string) => {
        const cleanDep = normalizePath(depId);
        let requestedVersion = ""; // explicit numeric version, if one was asked for
        // VaM only loads a dependency from the package's own library, so that copy comes first.
        const ownLibrary = isMixed && selectedPackage ? libraryOf(selectedPackage.filePath) : '';
        const searched = ownLibrary
            ? [...packages].sort((a, b) => Number(libraryOf(b.filePath) === ownLibrary) - Number(libraryOf(a.filePath) === ownLibrary))
            : packages;

        // 1. Try Path Match First (For "Used By" lookups where path is known)
        let found = searched.find(p => normalizePath(p.filePath) === cleanDep);

        // 2. Try Exact ID Match (For "Dependency" lookups)
        if (!found) {
            found = searched.find(p => {
                const id = `${p.meta.creator}.${p.meta.packageName}.${p.meta.version}`;
                return id.toLowerCase() === cleanDep;
            });
        }

        // 3. Family fallback: resolve to the best AVAILABLE version in this library.
        //    We no longer dead-end on a version mismatch — the exact version is often
        //    not the copy installed. If we substitute, we warn below.
        if (!found) {
            let searchCreator = "";
            let searchPkg = "";
            let searchVersion = "";

            // Parse "Creator.PackageName.Version": first dot splits the creator,
            // last dot splits the version, the middle is the (possibly dotted) name.
            const firstDot = cleanDep.indexOf('.');
            const lastDot = cleanDep.lastIndexOf('.');
            if (firstDot > 0 && lastDot > firstDot) {
                searchCreator = cleanDep.substring(0, firstDot);
                searchPkg = cleanDep.substring(firstDot + 1, lastDot);
                searchVersion = cleanDep.substring(lastDot + 1);
            } else if (firstDot > 0) {
                searchCreator = cleanDep.substring(0, firstDot);
                searchPkg = cleanDep.substring(firstDot + 1);
            }
            if (!isNaN(parseInt(searchVersion)) && searchVersion !== 'latest') {
                requestedVersion = searchVersion;
            }

            if (searchCreator && searchPkg) {
                const candidates = searched.filter(p =>
                    (p.meta.creator || "").toLowerCase() === searchCreator &&
                    (p.meta.packageName || "").toLowerCase() === searchPkg
                );
                if (candidates.length > 0) {
                    candidates.sort((a, b) =>
                        (b.meta.version || "").localeCompare(a.meta.version || "", undefined, { numeric: true })
                    );
                    found = candidates[0];
                }
            }
        }

        // 4. System check
        if (!found && cleanDep.startsWith("vam.core")) {
            addToast(`System Dependency: ${depId}`, "info");
            return;
        }

        if (found) {
            // Warn only when we had to substitute a different version than requested.
            if (requestedVersion && (found.meta.version || "").toLowerCase() !== requestedVersion) {
                addToast(`Exact version not found (${depId}) — showing v${found.meta.version}`, "info");
            }
            // On phones the panel covers the grid, so it moves on to the package itself.
            if (isPhone) openPackage(found);
            onLocatePackage(found);
            return;
        }

        // 5. Not in this library — jump to whichever library holds the best copy.
        jumpAcrossLibraries(depId, depId, requestedVersion);
    };

    // Calculate View Slice & Off-Screen Status
    const currentSlice = filteredPkgs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    // Specifically check if selected package is visible in the CURRENT PAGE of the grid
    const isOffScreen = !!(selectedPackage && !currentSlice.some(p => p.filePath === selectedPackage.filePath));

    // selectedPackage is a snapshot taken at selection time; rating/favourite
    // edits patch the `packages` array in place, so the details panel must read
    // the live object by filePath instead of the stale selection reference.
    const livePackage = selectedPackage
        ? packages.find(p => p.filePath === selectedPackage.filePath) ?? selectedPackage
        : null;
    const selectedIndex = livePackage ? filteredPkgs.findIndex(p => p.filePath === livePackage.filePath) : -1;

    const gridPrivacy = {
        censorThumbnails, blurAmount,
        hidePackageNames: censorThumbnails && hidePackageNames,
        hideCreatorNames: censorThumbnails && hideCreatorNames,
    };
    // With packages on screen, a notification tells it instead.
    const scanProblem = scanError && packages.length === 0 ? describeScanProblem(scanError) : null;
    const hasPages = filteredPkgs.length > itemsPerPage;
    const isListOnItsWay = loadedLibraryPath !== activeLibraryPath || (isScanActive && packages.length === 0 && scanSlots.phase === 'idle');

    const renderStandIn = () => {
        if (!hostLibrariesLoaded) return libraryLoadFailed ? <></> : <LoadingNotice>Loading your libraries…</LoadingNotice>;
        if (scanSlots.phase === 'held') return <ScanHoldNotice stages={scanStages} name={nameOf(activeLibraryPath)} onStop={() => void cancelScan()} />;
        if (isListOnItsWay) return <LoadingNotice>Loading the packages of {nameOf(activeLibraryPath)}…</LoadingNotice>;
        // The banner above already says why there is nothing.
        return scanProblem ? <></> : null;
    };

    return (
        <div className="flex-1 flex overflow-hidden relative">
            <div className="flex-1 flex flex-col overflow-hidden relative min-w-0">
                {libraryLoadFailed && (
                    <ErrorBanner
                        message="Couldn't load your libraries. Check the connection and try again."
                        actionLabel="Retry"
                        onAction={reloadHostLibraries}
                    />
                )}
                {scanProblem && <ErrorBanner message={`${scanProblem.title}. ${scanProblem.note}`} actionLabel="Try again" onAction={() => void scanPackages('requested')} />}

                <ScanPendingNotice count={pendingCount} />

                <div ref={scrollContainerRef} className="flex-1 overflow-auto custom-scrollbar [mask-image:linear-gradient(#000_calc(100%-28px),transparent)]">
                    {renderStandIn() ?? <CardGrid
                        packages={currentSlice}
                        currentPath={activeLibraryPath}
                        totalCount={packages.length}
                        onContextMenu={handleContextMenu}
                        onSelect={handlePackageClick}
                        onRate={setPackageRating}
                        onToggleFavorite={setPackageFavorite}
                        onOpenActionSheet={handleLongPress}
                        onToggleEnabled={toggleEnabled}
                        onToggleSelected={toggleSelected}
                        isSelecting={isSelecting}
                        selectedPkgId={selectedPackage?.filePath}
                        selectedIds={selectedIds}
                        viewMode={viewMode}
                        gridSize={gridSize}
                        {...gridPrivacy}
                        highlightedRequest={highlightedRequest}
                        isFiltered={searchQuery.trim().length > 0}
                        onClearFilters={clearFilters}
                        unansweredPage={unanswered && (unanswered === 'unused' ? <UnusedGapPage onClear={clearFilters} /> : <TakenDownGapPage onClear={clearFilters} />)}
                        isScanActive={isScanActive}
                    />}
                </div>

                {(hasPages || isSelecting) && (
                    <div className="relative z-10 shrink-0 flex flex-col gap-2 px-3 py-1 md:px-6 md:pt-2 md:pb-3.5">
                        {isSelecting && <SelectionBar privacy={gridPrivacy} />}
                        {hasPages && (
                            <Pagination
                                currentPage={currentPage}
                                totalItems={filteredPkgs.length}
                                itemsPerPage={itemsPerPage}
                                onChange={goToPage}
                            />
                        )}
                    </div>
                )}
            </div>

            <AnimatePresence>
                {(livePackage && isDetailsPanelOpen) && (
                    <PackageDetailsPanel
                        pkg={livePackage}
                        privacy={gridPrivacy}
                        isOffScreen={isOffScreen}
                        isCreatorFiltered={hasToken(searchQuery, 'creator', livePackage.meta.creator)}
                        onPrevious={selectedIndex > 0 ? () => navigate(-1, false) : undefined}
                        onNext={selectedIndex >= 0 && selectedIndex < filteredPkgs.length - 1 ? () => navigate(1, false) : undefined}
                        onClose={clearSelection}
                        onLocate={handleLocate}
                        onToggleCreatorFilter={creator => setSearchQuery(toggleToken(searchQuery, 'creator', creator))}
                        onRelatedClick={handleDependencyClick}
                        onShowMenu={showPanelMenu}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};
