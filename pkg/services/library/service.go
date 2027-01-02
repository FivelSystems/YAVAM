package library

import (
	"context"
	"yavam/pkg/models"
)

// LibraryService defines the core operations for VAM Package Management.
type LibraryService interface {
	// ── Scan ──────────────────────────────────────────────────────────────────

	// ScanFull is the three-phase scan entry point.
	// onDiscovered    fires during the Light Pass (skeleton data, no zip open).
	// onScanned       fires during the Hard Pass (full metadata; NO thumbnail bytes in payload).
	// onAnalysisDone  fires ONCE after the Link Pass with ALL results as a batch.
	//                 This avoids N×O(N) React state updates for large libraries.
	// onStage         fires on every meaningful progress tick across all three phases.
	ScanFull(
		ctx context.Context,
		libraryPath string,
		onDiscovered func(models.VarPackage),
		onScanned func(models.VarPackage),
		onAnalysisDone func([]PackageAnalysis),
		onStage func(ScanStageProgress),
	) error

	// Prioritize bumps the given package paths to the front of the Hard Pass queue.
	// Safe to call at any time; no-op if the Hard Pass is not currently running.
	Prioritize(paths []string)

	// SetCurrentPage is a convenience wrapper for Prioritize with page-change semantics.
	SetCurrentPage(paths []string)

	// ── Thumbnail Cache ───────────────────────────────────────────────────────

	ClearThumbnailCache() error
	ThumbnailCacheSize() (int64, error)

	// ── Read Operations ───────────────────────────────────────────────────────

	// Summarize reads the index, not the folders. Unknown libraries are left out.
	Summarize(libraries []string) map[string]models.LibrarySummary
	GetPackageContents(pkgPath string) ([]models.PackageContent, error)
	GetThumbnail(pkgPath string) ([]byte, error)

	// GetCachedPackages returns a library's packages reconstructed from the DB
	// index for instant (cache-first) grid paint, before a fresh scan reconciles.
	// Packages inside excludedFolders are left out, and nothing is compared with them.
	GetCachedPackages(libraryPath string, excludedFolders ...string) ([]models.VarPackage, error)

	// IndexedPackages is GetCachedPackages without the analysis of every package.
	IndexedPackages(libraryPath string, excludedFolders ...string) ([]models.VarPackage, error)

	// ListFiles lists the package files of a library from the disk. isComplete is
	// false if a part of it could not be read.
	ListFiles(libraryPath string) (files []models.VarPackage, isComplete bool, err error)

	// Reindex updates the index for single files after an action changed them, so
	// that no full scan is needed. Paths may name files that appeared, changed,
	// were enabled or disabled, or are gone.
	Reindex(libraryPath string, paths []string) error

	// LocateDependencies resolves dependency/dependent ids to the library holding
	// each, so the details panel can label and jump to cross-library packages.
	LocateDependencies(ids []string, isVisible func(libraryPath, path string) bool) map[string]models.DependencyLocation

	// SetRating stores a 0–5 star rating (0 = unrated) for a package family
	// ("Creator.Name"), version-agnostic. Persisted in user_metadata.
	SetRating(family string, rating int) error

	// SetFavorite marks/unmarks a package family ("Creator.Name") as a favourite.
	SetFavorite(family string, favorite bool) error

	// ── Write Operations ──────────────────────────────────────────────────────

	Install(files []string, targetLib string, overwrite bool, onProgress func(int, int, string)) ([]string, error)
	CheckCollisions(filePaths []string, destLibPath string) ([]string, error)
	CheckDependencies(pkgs []models.VarPackage) []models.VarPackage
	Toggle(pkgPath string, enable bool) (string, error)
}
