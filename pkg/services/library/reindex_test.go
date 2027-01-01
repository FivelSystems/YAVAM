package library

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"yavam/pkg/database"
	"yavam/pkg/models"
)

func newIndexedService(t *testing.T) (LibraryService, *database.DB, string) {
	t.Helper()
	db := newGraphTestDB(t)
	libraryPath := t.TempDir()
	if err := db.UpsertLibrary(libraryPath); err != nil {
		t.Fatal(err)
	}
	return NewLibraryService(nil, nil, db), db, libraryPath
}

func scanLibrary(t *testing.T, service LibraryService, libraryPath string) {
	t.Helper()
	err := service.ScanFull(context.Background(), libraryPath,
		func(models.VarPackage) {}, func(models.VarPackage) {}, func([]PackageAnalysis) {}, func(ScanStageProgress) {})
	if err != nil {
		t.Fatal(err)
	}
}

func cachedByName(t *testing.T, service LibraryService, libraryPath string, excluded ...string) map[string]models.VarPackage {
	t.Helper()
	packages, err := service.GetCachedPackages(libraryPath, excluded...)
	if err != nil {
		t.Fatal(err)
	}
	byName := make(map[string]models.VarPackage, len(packages))
	for _, pkg := range packages {
		byName[pkg.FileName] = pkg
	}
	return byName
}

func TestReindexFollowsSingleFiles(t *testing.T) {
	service, _, libraryPath := newIndexedService(t)
	kept := writeCleanupPackage(t, libraryPath, "A.Kept.1.var", `{"creatorName":"A","packageName":"Kept"}`)
	gone := writeCleanupPackage(t, libraryPath, "A.Gone.1.var", `{"creatorName":"A","packageName":"Gone"}`)
	scanLibrary(t, service, libraryPath)

	if err := os.Remove(gone); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(kept, kept+".disabled"); err != nil {
		t.Fatal(err)
	}
	added := writeCleanupPackage(t, libraryPath, "A.Added.1.var", `{"creatorName":"A","packageName":"Added","dependencies":{"B.Missing.1":{}}}`)
	if err := service.Reindex(libraryPath, []string{kept, gone, added}); err != nil {
		t.Fatal(err)
	}

	packages := cachedByName(t, service, libraryPath)
	if len(packages) != 2 {
		t.Fatalf("got %d packages, want 2: %v", len(packages), packages)
	}
	if disabled, found := packages["A.Kept.1.var.disabled"]; !found || disabled.IsEnabled {
		t.Errorf("the disabled file is not recorded as disabled: %+v", packages)
	}
	if missing := packages["A.Added.1.var"].MissingDeps; len(missing) != 1 {
		t.Errorf("dependencies of the added file: %v", missing)
	}
}

func TestReindexRefusesAFolderThatIsNoLibrary(t *testing.T) {
	service, _, _ := newIndexedService(t)
	other := t.TempDir()
	if err := service.Reindex(other, []string{filepath.Join(other, "A.One.1.var")}); !errors.Is(err, database.ErrLibraryNotFound) {
		t.Fatalf("got %v, want ErrLibraryNotFound", err)
	}
}

func TestExcludedFoldersAreNeitherListedNorCompared(t *testing.T) {
	service, _, libraryPath := newIndexedService(t)
	private := filepath.Join(libraryPath, "private")
	if err := os.Mkdir(private, 0o755); err != nil {
		t.Fatal(err)
	}
	meta := `{"creatorName":"A","packageName":"One"}`
	writeCleanupPackage(t, libraryPath, "A.One.1.var", meta)
	writeCleanupPackage(t, private, "A.One.2.var", meta)
	scanLibrary(t, service, libraryPath)

	if obsolete := cachedByName(t, service, libraryPath)["A.One.1.var"].ObsoletedBy; obsolete == "" {
		t.Fatal("version 1 should be obsolete while version 2 is in view")
	}
	packages := cachedByName(t, service, libraryPath, private)
	if len(packages) != 1 || packages["A.One.1.var"].ObsoletedBy != "" {
		t.Fatalf("the excluded folder still shows through: %+v", packages)
	}
}

func TestOnlyACompleteScanMarksTheLibraryAsScanned(t *testing.T) {
	service, db, libraryPath := newIndexedService(t)
	writeCleanupPackage(t, libraryPath, "A.One.1.var", `{"creatorName":"A","packageName":"One"}`)
	scanLibrary(t, service, libraryPath)

	lastScanned := func() int64 {
		libraries, err := db.GetLibraries()
		if err != nil {
			t.Fatal(err)
		}
		return libraries[0].LastScannedAt
	}
	if lastScanned() == 0 {
		t.Fatal("a complete scan was not recorded")
	}

	partial := newTestOrchestrator(libraryPath)
	partial.db = db
	libraryID, _, err := db.LibraryID(libraryPath)
	if err != nil {
		t.Fatal(err)
	}
	partial.recordScan(libraryID, false)
	if lastScanned() != 0 {
		t.Fatal("a scan with gaps must take the mark away")
	}
}
