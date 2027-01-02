import React, { useState, useRef, useEffect, useCallback } from 'react';
import TitleBar from './components/layout/TitleBar';
import { NavigationRail } from './features/layout/NavigationRail';
import { DeviceNotices } from './features/layout/DeviceNotices';
import { useAuth } from './features/auth/AuthContext';
import { CleanupScreen } from './features/cleanup/CleanupScreen';
import { DiscoverScreen } from './features/discover/DiscoverScreen';
import { FindMissingDialog } from './features/discover/FindMissingDialog';
import { RefusedNameNotice } from './features/settings/RefusedNameNotice';
import { SettingsPage } from './features/settings/SettingsPage';
import { FilterToolbar } from './features/layout/FilterToolbar';
import { PackageLayout } from './features/layout/PackageLayout';
import { CloseAppDialog } from './features/system/CloseAppDialog';
import { SystemModals } from './features/system/SystemModals';
import { PausedBanner } from './features/game-folder/PausedNote';
import { useSwitchNotices } from './features/game-folder/useSwitchNotices';
import { PocketWindow } from './features/pocket/PocketWindow';
import { PackageMenu } from './features/library/menu/PackageMenu';
import { usePackageShortcuts } from './features/library/menu/usePackageShortcuts';
import { useRandomPackage } from './hooks/useRandomPackage';
import { UploadModal } from './features/upload/UploadModal';
import { ToastContainer } from './features/layout/ToastContainer';
import { useRemoteScanNotices } from './features/layout/useRemoteScanNotices';
import { useScanNotices } from './features/layout/useScanNotices';
import { NoLibraryPage } from './features/library/NoLibraryPage';
import { SetupDialog } from './features/setup/SetupDialog';
import { isHost } from './services/host';
import DragDropOverlay from './features/upload/DragDropOverlay';
import { useToasts } from './context/ToastContext';

// Contexts
import { useKeybindSubscription } from './context/KeybindContext';
import { useScreenContext } from './context/ScreenContext';
import { useLibraryContext } from './context/LibraryContext';
import { usePackageContext } from './context/PackageContext';
import { useFilterContext } from './context/FilterContext';
import { ScanOverlay } from './features/layout/ScanOverlay';
import { JobResultDialog } from './features/jobs/JobResultDialog';
import { JobsCard } from './features/jobs/JobsCard';
import { LibraryWindows } from './features/library-manager/LibraryWindows';
import { useLibraryWindow } from './features/library-manager/LibraryWindowContext';
import { LockedLibraryPage } from './features/library-manager/LockedLibraryPage';
import { useSelectionContext } from './context/SelectionContext';
import { VarPackage } from './types';
import { useDragDrop } from './hooks/useDragDrop';
import { usePrivacySettings } from './hooks/usePrivacySettings';
import { useLayoutSettings } from './hooks/useLayoutSettings';
import { useLibraryAccess } from './hooks/useLibraryAccess';
import { installUpdateAndRestart } from './services/installUpdate';

const HIGHLIGHT_DURATION_MS = 3000;

const DashboardContent = () => {
    const layout = useLayoutSettings();
    const { viewMode, setViewMode, gridSize, setGridSize } = layout;
    const privacy = usePrivacySettings();
    const { censorThumbnails, blurAmount, hidePackageNames, hideCreatorNames } = privacy;
    const shownPrivacy = {
        censorThumbnails, blurAmount,
        hidePackageNames: censorThumbnails && hidePackageNames,
        hideCreatorNames: censorThumbnails && hideCreatorNames,
    };
    const { isLocked, canAdd, isPaused } = useLibraryAccess();

    // -- Modal State --
    const [showUpdateModal, setShowUpdateModal] = useState(false);
    const [updateInfo, setUpdateInfo] = useState<any>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [whatsNew, setWhatsNew] = useState({ open: false, content: "", version: "" });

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
                if (!config.setupDone) return;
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

    const showWhatsNew = async () => {
        try {
            // @ts-ignore
            const app = window.go.main.App;
            const [content, version] = await Promise.all([app.GetChangelog(), app.GetAppVersion()]);
            setWhatsNew({ open: true, content, version });
        } catch (error) {
            addToast(`The list of changes could not be opened: ${error}`, 'error');
        }
    };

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
        libraries, activeLibraryPath, hostLibrariesLoaded, needsSetup, nameOf, shownLibraries
    } = useLibraryContext();
    const {
        locatePackage, resolvedLocate
    } = useFilterContext();
    const {
        clearSelection, selectedPackage, openPackage
    } = useSelectionContext();

    const { screen, setScreen } = useScreenContext();
    const { isGuest } = useAuth();
    useEffect(() => {
        if (isGuest && (screen === 'discover' || screen === 'cleanup')) setScreen('library');
    }, [isGuest, screen, setScreen]);
    useScanNotices();
    useRemoteScanNotices();
    useSwitchNotices();
    usePackageShortcuts();
    useRandomPackage();

    // Drag & Drop (Upload)
    const {
        isUploadModalOpen, setIsUploadModalOpen,
        uploadQueue, setUploadQueue, handleDrop, handleWebDrop
    } = useDragDrop(activeLibraryPath);

    const { open: openLibraryWindow } = useLibraryWindow();
    const hasLibrary = libraries.length > 0;
    const addDroppedFiles = useCallback((paths: string[]) => {
        if (hasLibrary) handleDrop(paths);
        else if (isHost() && !needsSetup) openLibraryWindow('add');
    }, [hasLibrary, needsSetup, handleDrop, openLibraryWindow]);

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
            openPackage(localInstance);
        }
        locatePackage(finalPkg.filePath, activeLibraryPath);
    };
    // -- Keybinds --
    useKeybindSubscription('open_settings', e => {
        e.preventDefault();
        setScreen(screen === 'settings' ? 'library' : 'settings');
    }, [screen, setScreen]);

    // -- Render --
    return (
        <div className="flex flex-col h-screen supports-[height:100dvh]:h-[100dvh] bg-canvas bg-glow text-content overflow-hidden font-sans selection:bg-accent/30"
            onDragOver={(e) => { e.preventDefault(); consumeDrag(e); }}
            onDragLeave={(e) => consumeDragLeave(e)}
            onDrop={async (e) => { e.preventDefault(); if (e.dataTransfer.files.length > 0) handleWebDrop(e.dataTransfer.files); }}
        >
            <TitleBar />

            <div className="flex-1 min-h-0 flex flex-col-reverse md:flex-row overflow-hidden relative">
                {/* Drag Overlay */}
                <DragDropOverlay onDrop={addDroppedFiles} />

                <NavigationRail />

                <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
                    <DeviceNotices />
                    {(screen === 'library' || screen === 'discover') && <PausedBanner libraries={screen === 'discover' ? [activeLibraryPath] : shownLibraries} />}
                    {screen === 'settings' ? (
                        <SettingsPage layout={layout} privacy={privacy} onShowWhatsNew={showWhatsNew} />
                    ) : screen === 'discover' ? (
                        <DiscoverScreen view={{ viewMode, setViewMode, gridSize, setGridSize }} privacy={shownPrivacy} />
                    ) : hostLibrariesLoaded && !hasLibrary ? (
                        <NoLibraryPage />
                    ) : isLocked(activeLibraryPath) ? (
                        <LockedLibraryPage />
                    ) : screen === 'cleanup' ? (
                        <CleanupScreen privacy={shownPrivacy} />
                    ) : (
                        <>
                            <FilterToolbar
                                viewMode={viewMode}
                                setViewMode={setViewMode}
                                gridSize={gridSize}
                                setGridSize={setGridSize}
                                onAddFiles={() => setIsUploadModalOpen(true)}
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

            <PackageMenu privacy={shownPrivacy} />
            <FindMissingDialog privacy={shownPrivacy} />
            <PocketWindow privacy={shownPrivacy} />

            <SystemModals
                showUpdateModal={showUpdateModal} setShowUpdateModal={setShowUpdateModal}
                updateInfo={updateInfo} isUpdating={isUpdating} handleUpdate={handleUpdate}
                whatsNew={whatsNew} setWhatsNew={setWhatsNew}
            />

            <UploadModal
                isOpen={isUploadModalOpen}
                onClose={() => setIsUploadModalOpen(false)}
                initialFiles={uploadQueue}
                onAppendFiles={() => setUploadQueue([])}
                libraries={libraries}
                initialLibrary={activeLibraryPath}
                canAddTo={path => canAdd(path) && !isLocked(path)}
                isPaused={isPaused}
                nameOf={nameOf}
                onSuccess={() => { clearSelection(); scanPackages(); }}
            />

            <CloseAppDialog />

            {loading && (
                <ScanOverlay
                    isCancelling={isCancelling}
                />
            )}

            {needsSetup && isHost() && <SetupDialog />}
            {isHost() && <RefusedNameNotice />}
            <LibraryWindows privacy={shownPrivacy} />
            <JobResultDialog privacy={shownPrivacy} />
            <ToastContainer><JobsCard privacy={shownPrivacy} /></ToastContainer>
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
