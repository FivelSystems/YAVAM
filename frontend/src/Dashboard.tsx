import React, { useState, useRef, useEffect, useCallback } from 'react';
import TitleBar from './components/layout/TitleBar';
import { NavigationRail } from './features/layout/NavigationRail';
import { CleanupScreen } from './features/cleanup/CleanupScreen';
import { FilterToolbar } from './features/layout/FilterToolbar';
import { PackageLayout } from './features/layout/PackageLayout';
import { SystemModals } from './features/system/SystemModals';
import { PackageActionModals } from './features/packages/PackageActionModals';
import { GlobalDialogs } from './components/common/GlobalDialogs';
import { ToastContainer } from './features/layout/ToastContainer';
import { EmptyState } from './features/layout/EmptyState';
import DragDropOverlay from './features/upload/DragDropOverlay';
import ContextMenu from './components/ui/ContextMenu';
import { ActionSheet } from './components/ui/ActionSheet';
import { useActionContext } from './context/ActionContext';
import { useToasts } from './context/ToastContext';

// Contexts
import { useKeybindSubscription } from './context/KeybindContext';
import { useLibraryKeybind, useScreenContext } from './context/ScreenContext';
import { useLibraryContext } from './context/LibraryContext';
import { usePackageContext } from './context/PackageContext';
import { useFilterContext } from './context/FilterContext';
import { ScanOverlay } from './features/layout/ScanOverlay';
import { useSelectionContext } from './context/SelectionContext';
import { VarPackage } from './types';
import { useDragDrop } from './hooks/useDragDrop';
import { usePrivacySettings } from './hooks/usePrivacySettings';
import { useLayoutSettings } from './hooks/useLayoutSettings';
import { installUpdateAndRestart } from './services/installUpdate';

const HIGHLIGHT_DURATION_MS = 3000;

const DashboardContent = () => {
    // -- UI State (View & Settings) --
    // These remain in Dashboard as they are purely presentational preferences or top-level UI toggles.
    // -- UI State (View & Settings) --
    // These remain in Dashboard as they are purely presentational preferences or top-level UI toggles.
    const {
        viewMode, setViewMode,
        gridSize, setGridSize,
        minimizeOnClose, setMinimizeOnClose
    } = useLayoutSettings();

    // Privacy Settings
    const {
        censorThumbnails, setCensorThumbnails,
        blurAmount, setBlurAmount,
        hidePackageNames, setHidePackageNames,
        hideCreatorNames, setHideCreatorNames
    } = usePrivacySettings();

    // -- Modal State --
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [showUpdateModal, setShowUpdateModal] = useState(false);
    const [updateInfo, setUpdateInfo] = useState<any>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [whatsNew, setWhatsNew] = useState({ open: false, content: "", version: "" });
    const [confirmationState, setConfirmationState] = useState<{
        isOpen: boolean; title: string; message: string; onConfirm: () => void; confirmText?: string; confirmStyle?: 'danger' | 'primary' | 'warning';
    }>({ isOpen: false, title: "", message: "", onConfirm: () => { } });

    // -- Data / Hooks --
    const { addToast } = useToasts();

    // -- Startup Checks (Updates & What's New) --
    useEffect(() => {
        const checkStartup = async () => {
            if (typeof window === 'undefined' || !('go' in window)) return; // Web mode skip

            try {
                // 1. Check for "What's New" (Version Change)
                // @ts-ignore
                const currentVersion = await window.go.main.App.GetAppVersion();
                // @ts-ignore
                const config = await window.go.main.App.GetConfig();
                const lastSeen = config.lastSeenVersion;

                if (currentVersion !== lastSeen) {
                    // @ts-ignore
                    const changelog = await window.go.main.App.GetChangelog();
                    setWhatsNew({ open: true, content: changelog, version: currentVersion });
                    // Note: We only update localStorage when they close the modal (in SystemModals)
                }

                // 2. Check for Updates (Remote)
                // @ts-ignore
                const update = await window.go.main.App.CheckForUpdates();
                if (update) {
                    setUpdateInfo(update);
                    setShowUpdateModal(true);
                }
            } catch (err) {
                console.error("Startup check failed:", err);
            }
        };

        checkStartup();
    }, []);

    const handleUpdate = async () => {
        if (!updateInfo) return;
        setIsUpdating(true);
        // @ts-ignore
        if (!await installUpdateAndRestart(window.go.main.App, updateInfo.downloadUrl, addToast)) {
            setIsUpdating(false);
            setShowUpdateModal(false);
        }
    };

    const {
        loading, isCancelling, packages, scanPackages
    } = usePackageContext();
    const {
        activeLibraryPath, needsSetup, setNeedsSetup, addLibrary
    } = useLibraryContext();
    const {
        itemsPerPage, setItemsPerPage,
        filteredPkgs, locatePackage, resolvedLocate
    } = useFilterContext();
    const {
        clearSelection, contextMenu, setContextMenu, selectedIds, selectedPackage, setSelectedPackage, setIsDetailsPanelOpen
    } = useSelectionContext();

    const {
        handleBulkToggle, handleOpenFolder, setInstallModal, handleCopyPath,
        handleCopyFiles, handleCutFile, handleDeleteClick, handleInstantMerge, handleSingleResolve,
        setPackageRating, setPackageFavorite
    } = useActionContext();
    const { screen } = useScreenContext();

    // Drag & Drop (Upload)
    const {
        isUploadModalOpen, setIsUploadModalOpen,
        uploadQueue, setUploadQueue, handleDrop, handleWebDrop
    } = useDragDrop(activeLibraryPath);

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [highlightedRequest, setHighlightedRequest] = useState<{ id: string; ts: number } | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const highlightPackage = useCallback((filePath: string) => {
        if (timerRef.current) clearTimeout(timerRef.current);
        setHighlightedRequest({ id: filePath, ts: Date.now() });
        timerRef.current = setTimeout(() => {
            setHighlightedRequest(null);
            timerRef.current = null;
        }, HIGHLIGHT_DURATION_MS);
    }, []);

    useEffect(() => {
        if (resolvedLocate) highlightPackage(resolvedLocate.filePath);
    }, [resolvedLocate, highlightPackage]);

    const handleLocatePackage = (targetPkg: VarPackage) => {
        const targetId = `${targetPkg.meta.creator}.${targetPkg.meta.packageName}.${targetPkg.meta.version}`;
        const isLoaded = packages.some(p => p.filePath === targetPkg.filePath);
        const localInstance = isLoaded
            ? undefined
            : packages.find(p => `${p.meta.creator}.${p.meta.packageName}.${p.meta.version}` === targetId);
        const finalPkg = localInstance ?? targetPkg;

        // A selection left over from another library points at a package this library does not hold.
        if (localInstance && selectedPackage?.filePath !== localInstance.filePath) {
            setSelectedPackage(localInstance);
        }
        locatePackage(finalPkg.filePath, activeLibraryPath);
    };
    // -- Keybinds --
    useKeybindSubscription('toggle_settings', () => setIsSettingsOpen(prev => !prev), [setIsSettingsOpen]);
    useLibraryKeybind('random_pkg',() => {
        if (filteredPkgs.length === 0) return;
        const randomIndex = Math.floor(Math.random() * filteredPkgs.length);
        const randomPkg = filteredPkgs[randomIndex];
        setSelectedPackage(randomPkg);
        setIsDetailsPanelOpen(true);
    }, [filteredPkgs, setSelectedPackage, setIsDetailsPanelOpen]);

    // -- Early Returns for Setup / Empty States --
    if (needsSetup) {
        return (
            <EmptyState
                needsSetup={needsSetup}
                setNeedsSetup={setNeedsSetup}
                addLibrary={addLibrary}
                activeLibraryPath={activeLibraryPath}
            />
        );
    }

    // -- Render --
    return (
        <div className="flex flex-col h-screen supports-[height:100dvh]:h-[100dvh] bg-gray-900 text-gray-100 overflow-hidden font-sans selection:bg-blue-500/30"
            onDragOver={(e) => { e.preventDefault(); consumeDrag(e); }}
            onDragLeave={(e) => consumeDragLeave(e)}
            onDrop={async (e) => { e.preventDefault(); if (e.dataTransfer.files.length > 0) handleWebDrop(e.dataTransfer.files); }}
        >
            <TitleBar />

            <div className="flex-1 min-h-0 flex flex-col-reverse md:flex-row overflow-hidden relative">
                {/* Drag Overlay */}
                <DragDropOverlay onDrop={handleDrop} />

                <NavigationRail onOpenSettings={() => setIsSettingsOpen(true)} />

                <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-gray-900 relative">
                    {screen === 'cleanup' ? (
                        <CleanupScreen
                            privacy={{
                                censorThumbnails, blurAmount,
                                hidePackageNames: censorThumbnails && hidePackageNames,
                                hideCreatorNames: censorThumbnails && hideCreatorNames,
                            }}
                        />
                    ) : (
                        <>
                            <FilterToolbar
                                viewMode={viewMode}
                                setViewMode={setViewMode}
                                gridSize={gridSize}
                                setGridSize={setGridSize}
                            />

                            <PackageLayout
                                viewMode={viewMode}
                                gridSize={gridSize}
                                highlightedRequest={highlightedRequest}
                                onLocatePackage={handleLocatePackage}
                                scrollContainerRef={scrollContainerRef}
                                censorThumbnails={censorThumbnails}
                                blurAmount={blurAmount}
                                hidePackageNames={hidePackageNames}
                                hideCreatorNames={hideCreatorNames}
                            />
                        </>
                    )}
                </div>
            </div>

            {/* -- Modals -- */}

            {contextMenu.open && contextMenu.pkg && contextMenu.mode === 'anchored' && (
                <ContextMenu
                    x={contextMenu.x}
                    y={contextMenu.y}
                    pkg={contextMenu.pkg}
                    selectedCount={selectedIds.has(contextMenu.pkg.filePath) ? selectedIds.size : 1}
                    onClose={() => setContextMenu({ ...contextMenu, open: false })}
                    onToggle={(p) => handleBulkToggle(p)}
                    onOpenFolder={handleOpenFolder}
                    onDownload={(p) => {
                        let targets = [p];
                        if (selectedIds.has(p.filePath) && selectedIds.size > 1) {
                            targets = packages.filter(pkg => selectedIds.has(pkg.filePath));
                        }
                        setInstallModal({ open: true, pkgs: targets });
                    }}
                    onCopyPath={handleCopyPath}
                    onCopyFiles={(pkgs) => {
                        // If they clicked "Copy Selected Files" on a package that is selected, copy all selected
                        const pkg = pkgs[0];
                        if (pkg && selectedIds.has(pkg.filePath) && selectedIds.size > 1) {
                            const targets = packages.filter(p => selectedIds.has(p.filePath));
                            handleCopyFiles(targets);
                        } else {
                            handleCopyFiles(pkgs);
                        }
                    }}
                    onCutFile={handleCutFile}
                    onDelete={handleDeleteClick}
                    onMerge={(p) => handleInstantMerge(p, false)}
                    onMergeInPlace={(p) => handleInstantMerge(p, true)}
                    onResolve={handleSingleResolve}
                    onSetRating={setPackageRating}
                    onSetFavorite={setPackageFavorite}
                />
            )}

            {/* Mobile presentation of the same actions — stays mounted (unlike
                ContextMenu) so its slide-up/down exit animation can play; `pkg`
                going null is what closes it. */}
            <ActionSheet
                pkg={contextMenu.open && contextMenu.mode === 'sheet' ? contextMenu.pkg : null}
                selectedCount={contextMenu.pkg && selectedIds.has(contextMenu.pkg.filePath) ? selectedIds.size : 1}
                onClose={() => setContextMenu({ ...contextMenu, open: false })}
                onToggle={(p) => handleBulkToggle(p)}
                onOpenFolder={handleOpenFolder}
                onDownload={(p) => {
                    let targets = [p];
                    if (selectedIds.has(p.filePath) && selectedIds.size > 1) {
                        targets = packages.filter(pkg => selectedIds.has(pkg.filePath));
                    }
                    setInstallModal({ open: true, pkgs: targets });
                }}
                onCopyPath={handleCopyPath}
                onCopyFiles={(pkgs) => {
                    const pkg = pkgs[0];
                    if (pkg && selectedIds.has(pkg.filePath) && selectedIds.size > 1) {
                        const targets = packages.filter(p => selectedIds.has(p.filePath));
                        handleCopyFiles(targets);
                    } else {
                        handleCopyFiles(pkgs);
                    }
                }}
                onCutFile={handleCutFile}
                onDelete={handleDeleteClick}
                onMerge={(p) => handleInstantMerge(p, false)}
                onMergeInPlace={(p) => handleInstantMerge(p, true)}
                onResolve={handleSingleResolve}
                onSetRating={setPackageRating}
                onSetFavorite={setPackageFavorite}
            />

            <SystemModals
                isSettingsOpen={isSettingsOpen}
                setIsSettingsOpen={setIsSettingsOpen}
                // App Settings
                isGuest={false} // AuthContext needed? For now defaulting.
                isWeb={typeof window !== 'undefined' && !('go' in window)}
                gridSize={gridSize}
                setGridSize={setGridSize}
                itemsPerPage={itemsPerPage}
                setItemsPerPage={setItemsPerPage}
                minimizeOnClose={minimizeOnClose}
                handleSetMinimize={setMinimizeOnClose}
                maxToasts={5} setMaxToasts={() => { }}
                handleClearData={() => setConfirmationState({
                    isOpen: true,
                    title: "Clear All Data",
                    message: "Are you sure? This will reset all settings and caches.",
                    onConfirm: () => { /* Logic */ setConfirmationState(prev => ({ ...prev, isOpen: false })) },
                    confirmStyle: 'danger'
                })}
                // Privacy
                censorThumbnails={censorThumbnails} setCensorThumbnails={setCensorThumbnails}
                blurAmount={blurAmount} setBlurAmount={setBlurAmount}
                hidePackageNames={hidePackageNames} setHidePackageNames={setHidePackageNames}
                hideCreatorNames={hideCreatorNames} setHideCreatorNames={setHideCreatorNames}
                // Update
                showUpdateModal={showUpdateModal} setShowUpdateModal={setShowUpdateModal}
                updateInfo={updateInfo} isUpdating={isUpdating} handleUpdate={handleUpdate}
                whatsNew={whatsNew} setWhatsNew={setWhatsNew}
            />

            <PackageActionModals
                isUploadModalOpen={isUploadModalOpen}
                setIsUploadModalOpen={setIsUploadModalOpen}
                uploadQueue={uploadQueue}
                setUploadQueue={setUploadQueue}
                onUploadSuccess={() => { clearSelection(); scanPackages(); }}
            />

            <GlobalDialogs
                confirmationState={confirmationState}
                setConfirmationState={setConfirmationState}
            />

            {/* Non-Blocking Scan Overlay */}
            {/* Scan Blocking Overlay */}
            {loading && (
                <ScanOverlay
                    isCancelling={isCancelling}
                />
            )}

            <ToastContainer />
        </div>
    );
};

// -- Utilities for Drag --
const consumeDrag = (_e: React.DragEvent) => {
    // If we want to detect drag ENTERING window...
    // The useDragDrop hook usually attaches listeners to window.
    // Dashboard just renders the Overlay based on `isDragActive`.
};
const consumeDragLeave = (_e: React.DragEvent) => { };


// -- Root Component --
import { AppProviders } from './context/AppProviders';

export default function Dashboard() {
    return (
        <AppProviders>
            <DashboardContent />
        </AppProviders>
    );
}
