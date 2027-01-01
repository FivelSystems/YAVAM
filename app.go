package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"yavam/pkg/appicon"
	yavamfs "yavam/pkg/fs"
	"yavam/pkg/manager"
	"yavam/pkg/models"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/config"
	"yavam/pkg/services/library"
	"yavam/pkg/services/remoteaccess"
	"yavam/pkg/updater"
	"yavam/pkg/utils"

	"yavam/pkg/server"

	_ "embed"

	stdruntime "runtime"

	"github.com/energye/systray"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed build/windows/icon.ico
var iconData []byte

//go:embed wails.json
var wailsConfig []byte

//go:embed CHANGELOG.md
var changelogData string

// App struct
type App struct {
	ctx                 context.Context
	manager             *manager.Manager
	server              *server.Server
	auth                auth.AuthService
	minimizeOnClose     bool
	assets              fs.FS
	isQuitting          bool
	trayRunning         bool
	pendingFactoryReset bool // Flag to trigger wipe on restart

	// Scan Cancellation
	scanMu     sync.Mutex
	scanCancel context.CancelFunc
	scanWg     sync.WaitGroup

	remoteAccess *remoteaccess.Service // nil when the auth service failed to start

	nativeDialogs nativeDialogGate

	windowIcon appicon.Window
	trayIcon   atomic.Pointer[[]byte] // nil until the interface sends the icon of its theme
}

// NewApp creates a new App application struct
func NewApp(assets fs.FS, m *manager.Manager) *App {
	if m == nil {
		m = manager.NewManager(nil, nil, nil)
	}
	return &App{
		manager: m,
		assets:  assets,
	}
}

func (a *App) GetLibraryCounts(libraries []string) map[string]int {
	return a.manager.GetLibraryCounts(libraries)
}

// Log writes a message to the persistent application log
func (a *App) Log(level string, message string) {
	log.Printf("[%s] %s\n", level, message)
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	log.Println("[App] Startup lifecycle begin...")

	// Initialize Logger

	updater.CleanupOld()

	// Sub into frontend/dist
	subAssets, err := fs.Sub(a.assets, "frontend/dist")
	if err != nil {
		// Fallback or panic? In dev mode this might fail if using real fs?
		// Actually Wails passes `embed.FS` in main.go
		// If it fails, maybe we just pass raw assets?
		subAssets = a.assets
	}

	// Initialize Auth Service
	authConfigPath := filepath.Join(a.manager.DataPath, "auth.json")
	authService, authErr := auth.NewSimpleAuthService(authConfigPath)
	if authErr != nil {
		log.Printf("[App] Failed to initialize auth service: %v\n", authErr)
	} else {
		a.auth = authService
	}

	a.server = server.NewServer(ctx, a.manager, a.auth, subAssets, a.GetAppVersion(), func() {
		runtime.WindowShow(ctx)
	})
	if a.auth != nil {
		a.remoteAccess = remoteaccess.NewService(a.manager, a.server, a.auth)
	}

	// Check Server Config
	cfg := a.manager.GetConfig()
	if cfg.ServerEnabled {
		go func() {
			// Use GetLibraries() — reads from DB, not from config.json
			// (config.json libraries array is zeroed after Phase 2 migration)
			if err := a.server.Start(config.ResolveBindHost(cfg.ServerBindAddress), cfg.ListenPort(), a.manager.GetLibraries()); err == nil {
				runtime.EventsEmit(a.ctx, "server:status:changed", true)
			}
		}()
	}
}

func (a *App) GetPackageContents(pkgPath string) ([]models.PackageContent, error) {
	if err := a.manager.ValidatePath(pkgPath); err != nil {
		return nil, err
	}
	return a.manager.GetPackageContents(pkgPath)
}

// GetPackageThumbnail returns the Base64 encoded thumbnail for a package
func (a *App) GetPackageThumbnail(pkgPath string) (string, error) {
	if err := a.manager.ValidatePath(pkgPath); err != nil {
		return "", err
	}
	bytes, err := a.manager.GetThumbnail(pkgPath)
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(bytes), nil
}

func (a *App) OpenFolderInExplorer(path string) {
	if err := a.manager.ValidatePath(path); err != nil {
		fmt.Println("Security: OpenFolder access denied:", err)
		return
	}
	err := a.manager.OpenFolder(path)
	if err != nil {
		fmt.Println("Error opening folder:", err)
	}
}

// DeleteFileToRecycleBin sends a single file to the recycle bin.
// The returned error, if any, wraps yavamfs.ErrFileNotFound (file was
// already gone — no bytes were freed) or yavamfs.ErrUnsafeRecycleBinVolume
// (the volume has no recycle bin; nothing was deleted) — check with
// errors.Is on the Go side, or match the message substring from the JS side.
func (a *App) DeleteFileToRecycleBin(path string) error {
	return a.manager.DeleteToTrash(path)
}

// CleanUpPackage sends one file suggested by Cleanup to the recycle bin if the
// suggestion still holds on disk. Errors are those of DeleteFileToRecycleBin,
// plus library.ErrCleanupRefused with the reason the file was left alone.
func (a *App) CleanUpPackage(libraryPath string, item models.CleanupItem) error {
	return a.manager.CleanUpPackage(libraryPath, item)
}

// BulkDeleteFilesToRecycleBin deletes multiple files to the recycle bin.
// Every file is attempted regardless of prior failures.
// Returns one BulkDeleteResult per input path so the UI can report per-file
// outcomes, distinguishing an actual trash operation (Success) from a file
// that was already gone (AlreadyMissing) or a volume without a recycle bin
// where the file was deliberately left untouched (UnsafeVolume).
func (a *App) BulkDeleteFilesToRecycleBin(paths []string) []models.BulkDeleteResult {
	results := make([]models.BulkDeleteResult, 0, len(paths))
	for _, path := range paths {
		res := models.BulkDeleteResult{FilePath: path}
		err := a.manager.DeleteToTrash(path)
		switch {
		case err == nil:
			res.Success = true
		case errors.Is(err, yavamfs.ErrFileNotFound):
			res.AlreadyMissing = true
		case errors.Is(err, yavamfs.ErrUnsafeRecycleBinVolume):
			res.UnsafeVolume = true
			res.Error = err.Error()
		default:
			res.Error = err.Error()
		}
		results = append(results, res)
	}
	return results
}

// BulkDeleteFilesToRecycleBinAsync starts a background deletion of multiple files.
// It returns immediately — the caller should NOT await any return value.
// Progress is streamed via two Wails events:
//
//	"delete:progress" — fired after each file: { current, total, filePath, success, error, alreadyMissing, unsafeVolume }
//	"delete:complete" — fired once when all files are done: { succeeded, failed[], alreadyMissing[], unsafeVolume[] }
//
// alreadyMissing means the file no longer existed (no bytes were freed by
// this operation); unsafeVolume means the file sits on a volume without a
// recycle bin and was deliberately left untouched.
func (a *App) BulkDeleteFilesToRecycleBinAsync(paths []string) {
	go func() {
		total := len(paths)
		succeeded := 0
		failed := make([]string, 0)
		alreadyMissing := make([]string, 0)
		unsafeVolume := make([]string, 0)

		for i, path := range paths {
			err := a.manager.DeleteToTrash(path)

			var errStr string
			isAlreadyMissing := false
			isUnsafeVolume := false

			switch {
			case err == nil:
				succeeded++
			case errors.Is(err, yavamfs.ErrFileNotFound):
				isAlreadyMissing = true
				alreadyMissing = append(alreadyMissing, path)
			case errors.Is(err, yavamfs.ErrUnsafeRecycleBinVolume):
				isUnsafeVolume = true
				errStr = err.Error()
				unsafeVolume = append(unsafeVolume, path)
			default:
				errStr = err.Error()
				failed = append(failed, path)
			}

			runtime.EventsEmit(a.ctx, "delete:progress", map[string]interface{}{
				"current":        i + 1,
				"total":          total,
				"filePath":       path,
				"success":        err == nil,
				"error":          errStr,
				"alreadyMissing": isAlreadyMissing,
				"unsafeVolume":   isUnsafeVolume,
			})
		}

		runtime.EventsEmit(a.ctx, "delete:complete", map[string]interface{}{
			"succeeded":      succeeded,
			"failed":         failed,
			"alreadyMissing": alreadyMissing,
			"unsafeVolume":   unsafeVolume,
		})
	}()
}

// CopyPackagesToLibrary copies a list of package files to a destination library
// Returns list of collided filenames (if overwrite=false) or error
func (a *App) CopyPackagesToLibrary(filePaths []string, destLibPath string, overwrite bool) ([]string, error) {
	return a.manager.CopyPackagesToLibrary(filePaths, destLibPath, overwrite, func(current, total int, filename string, status string) {
		runtime.EventsEmit(a.ctx, "install-progress", map[string]interface{}{
			"current":  current,
			"total":    total,
			"filename": filename,
			"status":   status,
		})
	})
}

// CheckCollisions checks if files already exist in the destination library without copying
func (a *App) CheckCollisions(filePaths []string, destLibPath string) ([]string, error) {
	return a.manager.CheckCollisions(filePaths, destLibPath)
}

func (a *App) CopyFilesToClipboard(paths []string) {
	err := a.manager.CopyFilesToClipboard(paths)
	if err != nil {
		fmt.Println("Error copying files to clipboard:", err)
	}
}

func (a *App) CutFileToClipboard(path string) {
	err := a.manager.CutFileToClipboard(path)
	if err != nil {
		fmt.Println("Error cutting file to clipboard:", err)
	}
}

// DownloadPackage copies a file to the target directory (or default Downloads)
func (a *App) DownloadPackage(pkgPath string, customPath string) error {
	targetDir := customPath
	if targetDir == "" {
		home, _ := os.UserHomeDir()
		targetDir = filepath.Join(home, "Downloads")
	}
	return a.manager.DownloadPackage(pkgPath, targetDir)
}

// GetUserDownloadsDir returns the default user downloads directory
func (a *App) GetUserDownloadsDir() string {
	home, _ := os.UserHomeDir()
	return filepath.Join(home, "Downloads")
}

// Greet returns a greeting for the given name
func (a *App) Greet(name string) string {
	return fmt.Sprintf("Hello %s, It's show time!", name)
}

// Login validates credentials using secure Challenge-Response flow
// This runs LOCALLY inside the Wails app, so it acts as the "Client"
func (a *App) Login(username, password string) (string, error) {
	if a.auth == nil {
		return "", fmt.Errorf("auth service not initialized")
	}

	// Simplified Login
	return a.auth.Login(username, password, "Desktop Client", "")
}

// GetAppVersion returns the current application version
func (a *App) GetAppVersion() string {
	var cfg struct {
		Info struct {
			ProductVersion string `json:"productVersion"`
		} `json:"info"`
	}
	if err := json.Unmarshal(wailsConfig, &cfg); err != nil {
		return "Error"
	}
	return cfg.Info.ProductVersion
}

func (a *App) GetDiskSpace(path string) (manager.DiskSpaceInfo, error) {
	if err := a.manager.ValidatePath(path); err != nil {
		return manager.DiskSpaceInfo{}, err
	}
	return a.manager.GetDiskSpace(path)
}

func (a *App) GetFileDetails(paths []string) ([]models.FileDetail, error) {
	return a.manager.GetFileDetails(paths)
}

// CancelScan signals the running scan to stop
// and waits for it to finish
func (a *App) CancelScan() {
	a.scanMu.Lock()
	if a.scanCancel != nil {
		a.scanCancel()
	}
	a.scanMu.Unlock()
	a.scanWg.Wait()
}

// SetCurrentPage tells the Hard Pass to prioritise the packages on the user's current page.
// Call this on every page navigation with the file paths currently visible on screen.
func (a *App) SetCurrentPage(paths []string) {
	a.manager.SetCurrentPage(paths)
}

// PrioritizePackage bumps a single package to the front of the Hard Pass queue.
// Call this when the user clicks a package card before it has finished scanning.
func (a *App) PrioritizePackage(path string) {
	a.manager.Prioritize([]string{path})
}

// ClearThumbnailCache deletes all cached package cover images.
func (a *App) ClearThumbnailCache() error {
	return a.manager.ClearThumbnailCache()
}

// GetThumbnailCacheSize returns the total size of the thumbnail cache in bytes.
func (a *App) GetThumbnailCacheSize() (int64, error) {
	return a.manager.ThumbnailCacheSize()
}

// ScanPackages triggers the scan process
// GetCachedPackages returns the library's packages from the DB index for an
// instant grid paint; the frontend calls this before ScanPackages reconciles
// with disk. Returns an empty slice (never a UI error) when nothing is cached.
func (a *App) GetCachedPackages(vamPath string) []models.VarPackage {
	if vamPath == "" || vamPath == "." {
		return []models.VarPackage{}
	}
	pkgs, err := a.manager.GetCachedPackages(vamPath)
	if err != nil {
		runtime.LogWarningf(a.ctx, "GetCachedPackages(%q): %v", vamPath, err)
		return []models.VarPackage{}
	}
	if pkgs == nil {
		return []models.VarPackage{}
	}
	return pkgs
}

// LocateDependencies resolves dependency/dependent ids (from the details panel)
// to the library that holds each, so the UI can label cross-library entries and
// jump to them. Ids may be declared dependency strings or "creator.name" families.
func (a *App) LocateDependencies(ids []string) map[string]models.DependencyLocation {
	if len(ids) == 0 {
		return map[string]models.DependencyLocation{}
	}
	return a.manager.LocateDependencies(ids)
}

// SetPackageRating stores a 0–5 star rating (0 clears) for a package family
// ("Creator.Name"), version-agnostic — every version of the family shares one
// rating. Persisted in the user_metadata table.
func (a *App) SetPackageRating(family string, rating int) error {
	return a.manager.SetPackageRating(family, rating)
}

// SetPackageFavorite marks a package family ("Creator.Name") as a favourite.
func (a *App) SetPackageFavorite(family string, favorite bool) error {
	return a.manager.SetPackageFavorite(family, favorite)
}

func (a *App) ScanPackages(vamPath string) error {
	if vamPath == "" || vamPath == "." {
		return nil
	}

	// Cancel any previous scan and wait for it to finish.
	a.CancelScan()

	a.scanMu.Lock()
	ctx, cancel := context.WithCancel(a.ctx)
	a.scanCancel = cancel
	a.scanMu.Unlock()

	libraryPath := a.scanEventLibrary(vamPath)
	a.scanWg.Add(1)
	go func() {
		defer a.scanWg.Done()
		defer cancel()

		err := a.manager.ScanFull(
			ctx,
			vamPath,
			// Phase 1 — Light Pass: file discovered, no zip open yet
			func(pkg models.VarPackage) {
				a.emitScanEvent(libraryPath, "package:discovered", pkg)
			},
			// Phase 2 — Hard Pass: full metadata (no thumbnail bytes — lazy-loaded from cache)
			func(pkg models.VarPackage) {
				a.emitScanEvent(libraryPath, "package:scanned", pkg)
			},
			// Phase 3 — Link Pass: ALL analysis results in ONE batch event.
			// This replaces N individual "package:analyzed" events which caused
			// N × O(N) React state updates (O(N²) total) → freeze on large libraries.
			func(analyses []library.PackageAnalysis) {
				a.emitScanEvent(libraryPath, "scan:analysis:complete", analyses)
			},
			// Stage progress: emitted across all three phases
			func(sp library.ScanStageProgress) {
				a.emitScanEvent(libraryPath, "scan:stage", sp)
			},
		)

		if err != nil && !errors.Is(err, context.Canceled) {
			a.emitScanEvent(libraryPath, "scan:error", err.Error())
		} else if err == nil {
			a.emitScanEvent(libraryPath, "scan:complete", true)
		}
	}()

	return nil
}

// scanEventLibrary is the configured library a scan or install targets, in the
// stored form the frontend uses as its active library. An unconfigured path is
// passed through so the resulting scan:error still carries it.
func (a *App) scanEventLibrary(path string) string {
	if library, ok := a.manager.ResolveLibrary(path); ok {
		return library
	}
	return path
}

func (a *App) emitScanEvent(libraryPath, eventType string, data interface{}) {
	runtime.EventsEmit(a.ctx, eventType, models.ScanEvent{LibraryPath: libraryPath, Payload: data})
}

// TogglePackage enables or disables a package
func (a *App) TogglePackage(pkgPath string, enable bool, vamPath string, merge bool) (string, error) {
	// For this call we don't strictly need the full list if we trust the path,
	// passing nil for list for now as implementation above didn't use it except to search validation which we removed.
	return a.manager.TogglePackage(nil, pkgPath, enable, vamPath, merge)
}

// InstallFiles handles dropped files
func (a *App) InstallFiles(files []string, vamPath string) ([]string, error) {
	fmt.Printf("Backend received %d files to install\n", len(files))
	libraryPath := a.scanEventLibrary(vamPath)
	return a.manager.InstallPackage(files, vamPath, func(current, total int) {
		a.emitScanEvent(libraryPath, "scan:progress", map[string]int{"current": current, "total": total})
	})
}

// SelectDirectory opens a native dialog to select a folder
func (a *App) SelectDirectory() (string, error) {
	return a.nativeDialogs.open(func() (string, error) {
		return runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
			Title: "Select Library Folder",
		})
	})
}

// SetAlwaysOnTop toggles the window pinned state
func (a *App) SetAlwaysOnTop(onTop bool) {
	runtime.WindowSetAlwaysOnTop(a.ctx, onTop)
}

// Library Management
func (a *App) GetConfiguredLibraries() []string {
	return a.manager.GetLibraries()
}

func (a *App) AddConfiguredLibrary(path string) error {
	err := a.manager.AddLibrary(path)
	if err != nil {
		return err
	}
	a.UpdateServerLibraries(a.GetConfiguredLibraries())
	return nil
}

func (a *App) RemoveConfiguredLibrary(path string) error {
	err := a.manager.RemoveLibrary(path)
	if err == nil {
		a.UpdateServerLibraries(a.GetConfiguredLibraries())
	}
	return err
}

func (a *App) ReorderConfiguredLibraries(paths []string) error {
	err := a.manager.SetLibraries(paths)
	if err == nil {
		a.UpdateServerLibraries(paths)
	}
	return err
}

// Server Methods

func (a *App) UpdateServerLibraries(libraries []string) {
	if a.server != nil {
		a.server.UpdateLibraries(libraries)
	}
}

func (a *App) GetLocalIP() string {
	if a.server == nil {
		return ""
	}
	return a.server.GetOutboundIP()
}

func (a *App) SetMinimizeOnClose(val bool) {
	a.minimizeOnClose = val
}

// Shutdown performs clean cleanup of all resources
// Shutdown performs clean cleanup of all resources
func (a *App) Shutdown() {
	log.Println("[App] Shutdown started...")
	if a.server != nil && a.server.IsRunning() {
		log.Println("[App] Stopping server...")
		a.server.Stop()
		log.Println("[App] Server stopped.")
	}
	if a.manager != nil {
		log.Println("[App] Closing manager...")
		a.manager.Close()
		log.Println("[App] Manager closed.")
	}
	// Cancel any running scans
	a.CancelScan()
	log.Println("[App] Shutdown complete.")
}

func (a *App) onBeforeClose(ctx context.Context) (prevent bool) {
	// If doing factory reset OR restarting (isQuitting), force quit immediately
	log.Printf("[App] onBeforeClose called. isQuitting=%v, pendingFactoryReset=%v", a.isQuitting, a.pendingFactoryReset)
	if a.pendingFactoryReset || a.isQuitting {
		a.Shutdown()
		return false
	}

	// Minimize to tray if option enabled
	if a.minimizeOnClose {
		// Signal Frontend to Suspend (Dump textures/DOM)
		runtime.EventsEmit(ctx, "window:suspend")
		// Short delay to allow React to unmount? Not strictly necessary if hide is weird, but good practice.
		// Actually, WindowHide is instant. The event will fire.
		runtime.WindowHide(ctx)
		if !a.trayRunning {
			a.trayRunning = true
			// Start systray loop in a goroutine with thread lock
			go func() {
				stdruntime.LockOSThread()
				systray.Run(a.onTrayReady, a.onTrayExit)
			}()
		}
		return true
	}

	// Normal Close (User clicked X, and NOT minimizing)
	if a.server != nil && a.server.IsRunning() {
		res, err := runtime.MessageDialog(ctx, runtime.MessageDialogOptions{
			Type:          runtime.QuestionDialog,
			Title:         "Server Running",
			Message:       "The web server is currently running. Do you want to stop the server and quit?",
			Buttons:       []string{"Yes", "No"},
			DefaultButton: "No",
			CancelButton:  "No",
		})
		if err != nil {
			return false // On error, just close?
		}
		if res == "No" {
			return true // Prevent close
		}
	}

	a.Shutdown()
	return false
}

func (a *App) onSecondInstanceLaunch(secondInstanceData options.SecondInstanceData) {
	log.Printf("[App] Second Instance Launched! Args: %v", secondInstanceData.Args)
	runtime.WindowShow(a.ctx)
	if runtime.WindowIsMinimised(a.ctx) {
		runtime.WindowUnminimise(a.ctx)
	}
	runtime.EventsEmit(a.ctx, "window:restore")
	runtime.WindowSetAlwaysOnTop(a.ctx, true)
	runtime.WindowSetAlwaysOnTop(a.ctx, false)
}

// SetAppIcon shows the icon, given as base64 PNG images of several sizes, on the window and the
// taskbar, and on the tray the next time the app is minimised to it.
func (a *App) SetAppIcon(images []string) error {
	icon, err := appicon.Parse(images)
	if err != nil {
		return err
	}
	trayIcon := icon.ICO()
	a.trayIcon.Store(&trayIcon)
	return a.windowIcon.Show(icon)
}

func (a *App) onTrayReady() {
	if themed := a.trayIcon.Load(); themed != nil {
		systray.SetIcon(*themed)
	} else {
		systray.SetIcon(iconData)
	}
	systray.SetTitle("YAVAM")
	systray.SetTooltip("YAVAM")

	// Handle Left Click on Icon to Restore
	systray.SetOnClick(func(menu systray.IMenu) {
		runtime.WindowShow(a.ctx)
		if runtime.WindowIsMinimised(a.ctx) {
			runtime.WindowUnminimise(a.ctx)
		}
		runtime.EventsEmit(a.ctx, "window:restore")
		systray.Quit()
	})

	mShow := systray.AddMenuItem("Show Window", "Restore the window")
	mShow.Click(func() {
		runtime.WindowShow(a.ctx)
		if runtime.WindowIsMinimised(a.ctx) {
			runtime.WindowUnminimise(a.ctx)
		}
		runtime.EventsEmit(a.ctx, "window:restore")
		systray.Quit() // Stop the tray loop and remove icon
	})

	mQuit := systray.AddMenuItem("Quit", "Quit the application")
	mQuit.Click(func() {
		// Check if server is running
		if a.server != nil && a.server.IsRunning() {
			res, err := runtime.MessageDialog(a.ctx, runtime.MessageDialogOptions{
				Type:          runtime.QuestionDialog,
				Title:         "Server Running",
				Message:       "The web server is currently running. Do you want to stop the server and quit?",
				Buttons:       []string{"Yes", "No"},
				DefaultButton: "No",
				CancelButton:  "No",
			})
			if err != nil || res == "No" {
				return
			}
			a.server.Stop()
		}

		a.isQuitting = true
		systray.Quit()
		runtime.Quit(a.ctx)
	})
}

func (a *App) onTrayExit() {
	a.trayRunning = false
}

// OpenAppDataFolder opens the application data directory
func (a *App) OpenAppDataFolder() {
	a.manager.OpenFolder(a.manager.DataPath)
}

// ClearAppData sets the flag to wipe data on next launch
func (a *App) ClearAppData() error {
	a.pendingFactoryReset = true

	// Stop Server (release locks)
	if a.server != nil && a.server.IsRunning() {
		a.server.Stop()
	}

	// We do NOT delete files here. The new process will do it.
	return nil
}

// IsConfigured returns true if the app has been set up
func (a *App) IsConfigured() bool {
	return a.manager.IsConfigured()
}

// FinishSetup completes the setup wizard
func (a *App) FinishSetup() error {
	return a.manager.FinishSetup()
}

// GetConfig returns the current configuration.
// The `libraries` field is always populated from the DB (single source of truth
// after migration), never from config.json. A copy is returned to avoid
// mutating the shared config state.
func (a *App) GetConfig() *config.Config {
	cfg := a.manager.GetConfig()
	// Return a shallow copy with Libraries overridden from the DB.
	// This is the authoritative path after the Phase 2 migration.
	cfgCopy := *cfg
	cfgCopy.Libraries = a.manager.GetLibraries()
	return &cfgCopy
}

// CheckForUpdates checks the user's selected channel for a newer build.
func (a *App) CheckForUpdates() (*updater.UpdateInfo, error) {
	return updater.GetLatestVersion(a.GetAppVersion(), a.GetUpdateChannel())
}

// ApplyUpdate performs the update process
func (a *App) ApplyUpdate(url string) error {
	return updater.ApplyUpdate(url)
}

// GetUpdateChannel returns the persisted update channel, defaulting to stable
// for empty/legacy configs.
func (a *App) GetUpdateChannel() string {
	ch := a.manager.GetConfig().UpdateChannel
	if ch == updater.ChannelUnstable {
		return updater.ChannelUnstable
	}
	return updater.ChannelStable
}

// SetUpdateChannel persists the user's channel preference. The choice is a
// standing preference — it survives declining an offered install.
func (a *App) SetUpdateChannel(channel string) error {
	if channel != updater.ChannelStable && channel != updater.ChannelUnstable {
		return fmt.Errorf("invalid update channel: %q", channel)
	}
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.UpdateChannel = channel
	})
}

// CheckChannel returns the head build of the given channel when it DIFFERS from
// the currently running build — covering both an upgrade (stable → unstable) and
// a downgrade to a lower version (unstable → stable). Returns nil when the head
// matches the running build. Does not change the saved preference; the frontend
// persists that separately so it sticks even if the user defers the install.
func (a *App) CheckChannel(channel string) (*updater.UpdateInfo, error) {
	head, err := updater.GetChannelHead(channel)
	if err != nil {
		return nil, err
	}
	if head == nil {
		return nil, nil
	}
	if strings.TrimPrefix(head.Version, "v") == strings.TrimPrefix(a.GetAppVersion(), "v") {
		return nil, nil
	}
	return head, nil
}

// SetPublicAccess toggles the Public Access mode
func (a *App) SetPublicAccess(enabled bool) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.PublicAccess = enabled
	})
}

// SetServerEnabled toggles the HTTP Server on startup
func (a *App) SetServerEnabled(enabled bool) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.ServerEnabled = enabled
	})
}

// SetServerPort saves the port the HTTP server listens on from its next start.
func (a *App) SetServerPort(port string) error {
	if err := config.ValidatePort(port); err != nil {
		return err
	}
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.ServerPort = port
	})
}

// SetAuthPollInterval sets the polling interval for auth revocation check
func (a *App) SetAuthPollInterval(seconds int) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.AuthPollInterval = seconds
	})
}

// UI Preference Setters

func (a *App) SetGridSize(size int) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.GridSize = size
	})
}

func (a *App) SetSortMode(mode string) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.SortMode = mode
	})
}

func (a *App) SetItemsPerPage(count int) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.ItemsPerPage = count
	})
}

func (a *App) SetPrivacyOptions(censor bool, blur int, hidePackageNames bool, hideCreatorNames bool) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.CensorThumbnails = censor
		cfg.BlurAmount = blur
		cfg.HidePackageNames = hidePackageNames
		cfg.HideCreatorNames = hideCreatorNames
	})
}

// StartServer manually starts the HTTP Server
func (a *App) StartServer() error {
	cfg := a.manager.GetConfig()
	err := a.server.Start(config.ResolveBindHost(cfg.ServerBindAddress), cfg.ListenPort(), a.manager.GetLibraries())
	if err == nil {
		runtime.EventsEmit(a.ctx, "server:status:changed", true)
	}
	return err
}

// StopServer manually stops the HTTP Server
func (a *App) StopServer() error {
	err := a.server.Stop()
	if err == nil {
		runtime.EventsEmit(a.ctx, "server:status:changed", false)
	}
	return err
}

// IsServerRunning returns true if the HTTP server is active
func (a *App) IsServerRunning() bool {
	if a.server == nil {
		return false
	}
	return a.server.IsRunning()
}

// RestartApp restarts the application
func (a *App) RestartApp() error {
	a.isQuitting = true // Force quit mode for restart
	var args []string
	if a.pendingFactoryReset {
		args = append(args, "--factory-reset")
	}

	// Use unified restart logic
	err := utils.RestartApplication(func() {
		runtime.Quit(a.ctx)
	}, args...)
	if err != nil {
		a.isQuitting = false
		a.pendingFactoryReset = false // A later restart must not erase data by surprise.
	}
	return err
}

// GetChangelog returns the markdown content for the current version
func (a *App) GetChangelog() (string, error) {
	return utils.ExtractChangelogSection(changelogData, a.GetAppVersion()), nil
}

// SetLastSeenVersion updates the config with the latest seen version
func (a *App) SetLastSeenVersion(version string) error {
	return a.manager.UpdateConfig(func(cfg *config.Config) {
		cfg.LastSeenVersion = version
	})
}

// ExportSettings opens a dialog to save the settings zip
func (a *App) ExportSettings() (string, error) {
	// Open Save Dialog
	path, err := a.nativeDialogs.open(func() (string, error) {
		return runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
			Title:           "Export Settings",
			DefaultFilename: "YAVAM_Backup.zip",
			Filters: []runtime.FileFilter{
				{DisplayName: "Zip Files (*.zip)", Pattern: "*.zip"},
			},
		})
	})

	if err != nil || path == "" {
		return "", err
	}

	// Zip DataPath
	// We need DataPath. manager has it.
	dataPath := a.manager.DataPath
	return path, utils.ZipDirectory(dataPath, path)
}

// ImportSettings imports settings from a zip file and restarts
func (a *App) ImportSettings() error {
	zipPath, err := a.nativeDialogs.open(func() (string, error) {
		return runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
			Title: "Import Settings Backup",
			Filters: []runtime.FileFilter{
				{DisplayName: "Zip Files (*.zip)", Pattern: "*.zip"},
			},
		})
	})
	if err != nil {
		return err
	}
	if zipPath == "" {
		return nil // Cancelled
	}

	// 1. Validate Zip (Simple check: can we open it? utils.UnzipDirectory does checks)
	// But we want to check for config.json presence ideally.
	// For now, let's proceed with UnzipDirectory which is safe against Zip Slip.

	// Restore with file logging
	logPath := filepath.Join(a.manager.DataPath, "application.log")
	logFile, _ := os.OpenFile(logPath, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
	defer logFile.Close()

	logger := func(format string, args ...interface{}) {
		msg := fmt.Sprintf(format, args...)
		fmt.Print(msg)
		if logFile != nil {
			logFile.WriteString(time.Now().Format(time.RFC3339) + " " + msg)
		}
	}

	logger("[Import] Restoring backup from: %s\n", zipPath)

	// Clean up previous mess (YAVAM_Logs) if exists
	os.RemoveAll(utils.LegacyLogsDir())

	// 2. Wipe current DataPath?
	// If Unzip fails halfway, we might be in trouble.
	// Better: Unzip to temp, then swap.
	tempDir, err := os.MkdirTemp("", "yavam_restore")
	if err != nil {
		logger("[Import] Failed to create temp dir: %v\n", err)
		return err
	}
	defer os.RemoveAll(tempDir)

	if err := utils.UnzipDirectory(zipPath, tempDir); err != nil {
		logger("[Import] Failed to unzip to temp: %v\n", err)
		return fmt.Errorf("failed to unzip backup: %w", err)
	}

	// 3. Verify content — accept zips that contain config.json OR yavam.db (or both).
	// New backups include yavam.db; older backups only had config.json.
	hasConfig := false
	hasDB := false
	if _, err := os.Stat(filepath.Join(tempDir, "config.json")); err == nil {
		hasConfig = true
	}
	if _, err := os.Stat(filepath.Join(tempDir, "yavam.db")); err == nil {
		hasDB = true
	}
	if !hasConfig && !hasDB {
		logger("[Import] Invalid backup: neither config.json nor yavam.db found\n")
		return fmt.Errorf("invalid backup: missing config.json and yavam.db")
	}

	// 4. Overwrite DataPath
	// We remove old DataPath contents
	dataPath := a.manager.DataPath
	logger("[Import] Target DataPath: %s\n", dataPath)

	logger("[Import] Overwriting existing data (Merge mode)...\n")

	// No deletion - just overwrite/merge as requested by user.
	// utils.UnzipDirectory will overwrite existing files.
	// Ignored files (application.log) are handled in UnzipDirectory.

	if err := os.MkdirAll(dataPath, 0755); err != nil {
		logger("[Import] Failed to ensure DataPath: %v\n", err)
	}

	logger("[Import] Unzipping to live directory...\n")
	if err := utils.UnzipDirectory(zipPath, dataPath); err != nil {
		logger("[Import] Failed to final unzip: %v\n", err)
		return fmt.Errorf("failed to restore: %w", err)
	}

	logger("[Import] Restore complete. Restarting...\n")
	// 5. Restart
	if err := a.RestartApp(); err != nil {
		return fmt.Errorf("settings restored, but YAVAM could not restart: %w", err)
	}
	return nil
}
