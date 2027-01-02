package manager

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"sync"

	"yavam/pkg/database"
	"yavam/pkg/hub"
	"yavam/pkg/models"
	"yavam/pkg/services/config"
	"yavam/pkg/services/jobs"
	"yavam/pkg/services/library"
	"yavam/pkg/services/ownfiles"
	"yavam/pkg/services/system"
	"yavam/pkg/services/takendown"
	"yavam/pkg/utils"
)

type Manager struct {
	// Scanner removed (moved to service)
	system   system.SystemService
	library  library.LibraryService
	db       *database.DB
	mu       sync.Mutex
	DataPath string
	config   config.ConfigService
	scans    scanRegistry
	index    indexCache
	online   *online
	added    addedFiles

	// Jobs is all long work on packages.
	Jobs *jobs.Queue
	// OnJobsChanged and OnLibraryChanged tell the interface. Set them before use.
	OnJobsChanged    func(owner string)
	OnLibraryChanged func(libraryPath string)
	// OnLibrarySwitched tells that a library reads another folder now.
	OnLibrarySwitched func(from, to string)
	// OnOwnFilesChanged tells that it is known better which packages own files use, or
	// which libraries were read.
	OnOwnFilesChanged func()
	ownFiles          *ownfiles.Service
	// OnTakenDownChanged tells that it is known better which packages left the internet.
	OnTakenDownChanged func()
	takenDown          *takendown.Service

	// cleanupMu is held while a suggestion of Cleanup is verified and carried out.
	cleanupMu sync.Mutex
}

func (m *Manager) GetConfig() *config.Config {
	return m.config.Get()
}

func (m *Manager) UpdateConfig(fn func(*config.Config)) error {
	return m.config.Update(fn)
}

// Close cleans up resources including the database connection.
func (m *Manager) Close() error {
	m.Jobs.Close()
	if m.ownFiles != nil {
		m.ownFiles.Close()
	}
	if m.takenDown != nil {
		m.takenDown.Close()
	}
	m.flushAdded()
	if m.db != nil {
		if err := m.db.Close(); err != nil {
			log.Printf("[Manager] DB close error: %v", err)
		}
	}
	return nil
}

func NewManager(sys system.SystemService, lib library.LibraryService, cfg config.ConfigService) *Manager {
	dataPath := utils.DataDir()
	os.MkdirAll(dataPath, 0755)

	if sys == nil {
		sys = system.NewSystemService(nil)
	}

	// Open the SQLite database.
	var db *database.DB
	dbPath := filepath.Join(dataPath, "yavam.db")
	var dbErr error
	db, dbErr = database.Open(dbPath)
	if dbErr != nil {
		log.Printf("[Manager] Failed to open database: %v (continuing without persistence)", dbErr)
	}

	if lib == nil {
		lib = library.NewLibraryService(sys, nil, db)
	}

	m := &Manager{
		system:   sys,
		library:  lib,
		db:       db,
		config:   cfg,
		DataPath: dataPath,
		online:   newOnline(hub.NewCatalogue()),
	}
	m.Jobs = m.newJobQueue()
	if db != nil {
		m.ownFiles = ownfiles.NewService(db, m.usageChanged)
		m.takenDown = takendown.NewService(m.online.source, db, m.takenDownChanged)
	}

	// Imports the library list left in config.json by builds that predate the
	// database; the DB is the only home of the list from then on.
	if db != nil && cfg != nil {
		if c := cfg.Get(); c != nil && len(c.Libraries) > 0 {
			if err := db.MigrateLibrariesFromConfig(c.Libraries); err != nil {
				log.Printf("[Manager] Library migration warning: %v", err)
			} else {
				_ = cfg.Update(func(c *config.Config) {
					c.Libraries = []string{}
				})
			}
		}
	}

	return m
}

func (m *Manager) newJobQueue() *jobs.Queue {
	return jobs.NewQueue(func(owner string) {
		if m.OnJobsChanged != nil {
			m.OnJobsChanged(owner)
		}
	})
}

// ScanFull runs the three-phase scan and delegates to LibraryService.
func (m *Manager) ScanFull(
	ctx context.Context,
	rootPath string,
	onDiscovered func(models.VarPackage),
	onScanned func(models.VarPackage),
	onAnalysisDone func([]library.PackageAnalysis),
	onStage func(library.ScanStageProgress),
) error {
	if !m.IsConfiguredLibrary(rootPath) {
		return ErrPathNotAllowed
	}
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	defer m.scans.register(rootPath, cancel)()
	defer func() {
		m.RefreshOwnFiles()
		// The scan may have found packages that own files use.
		m.usageChanged()
	}()
	return m.library.ScanFull(ctx, rootPath, onDiscovered, onScanned, onAnalysisDone, onStage)
}

// IsConfiguredLibrary requires the exact library root, not a path inside one:
// a scan indexes the folder it is given as a whole library.
func (m *Manager) IsConfiguredLibrary(path string) bool {
	target := utils.CanonPath(path)
	for _, library := range m.GetLibraries() {
		if utils.CanonPath(library) == target {
			return true
		}
	}
	return false
}

// ResolveLibrary returns the configured library (in its stored form, exactly as
// GetLibraries reports it) that equals or contains path. With nested libraries
// the innermost one wins.
func (m *Manager) ResolveLibrary(path string) (string, bool) {
	target := utils.CanonPath(path)
	if target == "" {
		return "", false
	}
	best, bestLength := "", -1
	for _, library := range m.GetLibraries() {
		canonLibrary := utils.CanonPath(library)
		if utils.IsInsideFolder(target, canonLibrary) && len(canonLibrary) > bestLength {
			best, bestLength = library, len(canonLibrary)
		}
	}
	return best, bestLength >= 0
}

// Prioritize bumps the given paths to the front of the Hard Pass queue.
func (m *Manager) Prioritize(paths []string) { m.library.Prioritize(paths) }

// SetCurrentPage notifies the scan engine that the given paths are on the current page.
func (m *Manager) SetCurrentPage(paths []string) { m.library.SetCurrentPage(paths) }

// ClearThumbnailCache removes all cached thumbnail files.
func (m *Manager) ClearThumbnailCache() error { return m.library.ClearThumbnailCache() }

// ThumbnailCacheSize returns the total byte size of the thumbnail cache.
func (m *Manager) ThumbnailCacheSize() (int64, error) { return m.library.ThumbnailCacheSize() }

// GetPackageContents delegates to LibraryService
func (m *Manager) GetPackageContents(pkgPath string) ([]models.PackageContent, error) {
	return m.library.GetPackageContents(pkgPath)
}

// GetCachedPackages returns a library's packages from the DB index for instant
// (cache-first) grid paint, before a background scan reconciles with disk.
func (m *Manager) GetCachedPackages(libraryPath string, excludedFolders ...string) ([]models.VarPackage, error) {
	return m.library.GetCachedPackages(libraryPath, excludedFolders...)
}

// LocateDependencies resolves dependency/dependent ids to the library holding each,
// out of those that the viewer can look at.
func (m *Manager) LocateDependencies(viewer Viewer, ids []string) map[string]models.DependencyLocation {
	return m.library.LocateDependencies(ids, viewer.canLookAt)
}

// SetPackageRating stores a 0–5 star rating (0 = unrated) for a package family
// ("Creator.Name"), version-agnostic. Persisted in user_metadata.
func (m *Manager) SetPackageRating(family string, rating int) error {
	return m.library.SetRating(family, rating)
}

// SetPackageFavorite marks/unmarks a package family ("Creator.Name") as a favourite.
func (m *Manager) SetPackageFavorite(family string, favorite bool) error {
	return m.library.SetFavorite(family, favorite)
}

// TogglePackage delegates to LibraryService to rename packages between .var and .var.disabled
func (m *Manager) TogglePackage(pkgs []models.VarPackage, pkgID string, enable bool, vamPath string, merge bool) (string, error) {
	if err := m.ValidatePath(pkgID); err != nil {
		return "", err
	}
	return m.library.Toggle(pkgID, enable)
}

// InstallPackage copies files into the library at vamPath, which must be a configured
// library. Sources are not validated: they come from drag-and-drop or file pickers.
// Overwrite is forced.
func (m *Manager) InstallPackage(files []string, vamPath string, onProgress func(current, total int)) ([]string, error) {
	if err := m.ValidatePath(vamPath); err != nil {
		return nil, err
	}
	if err := m.requireAdding(vamPath); err != nil {
		return nil, err
	}
	installed, err := m.library.Install(files, vamPath, false, func(c, t int, f string) {
		if onProgress != nil {
			onProgress(c, t)
		}
	})
	m.FilesAdded(installed)
	return installed, err
}

func (m *Manager) checkDependencies(pkgs []models.VarPackage) []models.VarPackage {
	return m.library.CheckDependencies(pkgs)
}

// ErrPathNotAllowed is returned when a path is outside every configured library.
var ErrPathNotAllowed = errors.New("access denied: path not in allowed libraries")

// ValidatePath checks if the given path is within any of the configured library roots
// This is the global security check for file access
func (m *Manager) ValidatePath(path string) error {
	if path == "" {
		return fmt.Errorf("path is empty")
	}
	if _, isInside := m.ResolveLibrary(path); !isInside {
		return ErrPathNotAllowed
	}
	return nil
}

// ValidatePaths applies ValidatePath to every entry and fails on the first rejection.
func (m *Manager) ValidatePaths(paths []string) error {
	for _, path := range paths {
		if err := m.ValidatePath(path); err != nil {
			return err
		}
	}
	return nil
}

// User Configuration Methods

// OpenFolder opens the folder containing the file in File Explorer
// OpenFolder opens the folder containing the file in File Explorer securely
// OpenFolder opens the folder containing the file in File Explorer securely
func (m *Manager) OpenFolder(path string) error {
	cleanPath := filepath.Clean(path)
	return m.system.OpenFolder(cleanPath)
}

func (m *Manager) DeleteToTrash(path string) error {
	if err := m.ValidatePath(path); err != nil {
		return err
	}
	return m.system.DeleteToTrash(path)
}

// CopyFilesToClipboard copies the file objects to the clipboard (so they can be pasted in Explorer)
func (m *Manager) CopyFilesToClipboard(paths []string) error {
	if err := m.ValidatePaths(paths); err != nil {
		return err
	}
	return m.system.CopyFilesToClipboard(paths)
}

// CutFileToClipboard copies the file to clipboard with "Move" effect (Cut)
func (m *Manager) CutFileToClipboard(path string) error {
	if err := m.ValidatePath(path); err != nil {
		return err
	}
	return m.system.CutFileToClipboard(path)
}

// DownloadPackage copies a library package to destDir. Only the source is
// validated: the destination is a user-chosen export folder (or the default
// Downloads folder) and is intentionally outside the configured libraries.
func (m *Manager) DownloadPackage(pkgPath string, destDir string) error {
	if err := m.ValidatePath(pkgPath); err != nil {
		return err
	}
	sourceFile, err := os.Open(pkgPath)
	if err != nil {
		return err
	}
	defer sourceFile.Close()

	// Ensure destination directory exists
	// os.Stat returns error if not exists
	if _, err := os.Stat(destDir); os.IsNotExist(err) {
		return fmt.Errorf("destination directory does not exist: %s", destDir)
	}

	// Create destination file
	fileName := filepath.Base(pkgPath)
	destPath := filepath.Join(destDir, fileName)

	destFile, err := os.Create(destPath)
	if err != nil {
		return err
	}
	defer destFile.Close()

	_, err = io.Copy(destFile, sourceFile)
	return err
}

// CopyPackagesToLibrary copies a list of package files to a destination library.
// Sources and destination must all be inside configured libraries.
// Returns list of collided filenames (if overwrite=false) or error
func (m *Manager) CopyPackagesToLibrary(filePaths []string, destLibPath string, overwrite bool, onProgress func(current, total int, filename string, status string)) ([]string, error) {
	if err := m.ValidatePath(destLibPath); err != nil {
		return nil, err
	}
	if err := m.ValidatePaths(filePaths); err != nil {
		return nil, err
	}
	if err := m.requireAdding(destLibPath); err != nil {
		return nil, err
	}
	fmt.Printf("[Manager] CopyPackagesToLibrary called. Overwrite: %v, Count: %d\n", overwrite, len(filePaths))

	var collisions []string
	filesToInstall := filePaths

	// 1. If not overwriting, identify collisions and filter them out
	if !overwrite {
		cols, err := m.library.CheckCollisions(filePaths, destLibPath)
		if err != nil {
			return nil, err
		}
		if len(cols) > 0 {
			collisions = cols
			// Filter out collisions from filesToInstall
			// This is inefficient O(N*M) but N is small (drag drop)
			var filtered []string
			colMap := make(map[string]bool)
			for _, c := range collisions {
				colMap[c] = true
			}
			for _, f := range filePaths {
				base := filepath.Base(f)
				if colMap[base] {
					// Emit "skipped" event for UI
					if onProgress != nil {
						onProgress(0, 0, base, "skipped")
					}
				} else {
					filtered = append(filtered, f)
				}
			}
			filesToInstall = filtered
		}
	}

	// 2. Install the rest
	if len(filesToInstall) > 0 {
		// Wrap progress to match signature
		wrapperProgress := func(cur, tot int, filename string) {
			if onProgress != nil {
				onProgress(cur, tot, filename, "installing")
			}
		}

		// We use overwrite=true for the filtered list because we already handled collisions manually
		// Or overwrite=overwrite (which is false), but list is filtered so it shouldn't matter.
		// Using overwrite=true ensures we force copy the 'safe' ones.
		_, err := m.library.Install(filesToInstall, destLibPath, true, wrapperProgress)
		if err != nil {
			// If error mentions "ignored", it might be partial success.
			// Ideally we return collisions (if any) and the error.
			return collisions, err
		}
	}

	return collisions, nil
}

// FinishSetup marks the application as configured
func (m *Manager) FinishSetup() error {
	// Ensure directory exists (fixes "Path not found" error)
	if err := os.MkdirAll(m.DataPath, 0755); err != nil {
		return err
	}
	// Persist setupDone: true to config.json
	if err := m.config.FinishSetup(); err != nil {
		return err
	}
	return nil
}

// IsConfigured checks if the application setup is complete
func (m *Manager) IsConfigured() bool {
	return m.config.IsConfigured()
}

func (m *Manager) SummarizeLibraries(libraries []string) map[string]models.LibrarySummary {
	return m.library.Summarize(libraries)
}

type DiskSpaceInfo struct {
	Free      uint64 `json:"free"`
	Total     uint64 `json:"total"`
	TotalFree uint64 `json:"totalFree"`
}

func (m *Manager) GetDiskSpace(path string) (DiskSpaceInfo, error) {
	info, err := m.system.GetDiskSpace(path)
	if err != nil {
		return DiskSpaceInfo{}, err
	}

	return DiskSpaceInfo{
		Free:      info.Free,
		Total:     info.Total,
		TotalFree: info.TotalFree,
	}, nil
}

// CheckCollisions checks if files already exist in the destination library without copying
// CheckCollisions delegates to LibraryService
func (m *Manager) CheckCollisions(filePaths []string, destLibPath string) ([]string, error) {
	if err := m.ValidatePath(destLibPath); err != nil {
		return nil, err
	}
	return m.library.CheckCollisions(filePaths, destLibPath)
}

func (m *Manager) GetFileDetails(paths []string) ([]models.FileDetail, error) {
	return m.system.GetFileDetails(paths)
}
