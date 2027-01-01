package manager

import (
	"errors"
	"os"
	"path/filepath"
	"sync"
	"testing"

	yavamfs "yavam/pkg/fs"
	"yavam/pkg/models"
	"yavam/pkg/services/library"
)

func duplicateOf(path, keeper string, size int) models.CleanupItem {
	return models.CleanupItem{FilePath: path, Kind: models.CleanupDuplicate, Size: int64(size), KeeperPath: keeper}
}

func TestCleanUpPackageDeletesOnlyTheVerifiedCopy(t *testing.T) {
	m, sys, libraryDir, _ := newManagerWithLibrary(t)
	extra := filepath.Join(libraryDir, "A.B.1.var")
	keeper := filepath.Join(libraryDir, "A.B.1.var.disabled")
	writeFile(t, extra, "same")
	writeFile(t, keeper, "same")

	if err := m.CleanUpPackage(libraryDir, duplicateOf(extra, keeper, 4)); err != nil {
		t.Fatalf("valid cleanup failed: %v", err)
	}
	if len(sys.trashed) != 1 || sys.trashed[0] != extra {
		t.Fatalf("expected only %s in the recycle bin, got %v", extra, sys.trashed)
	}

	writeFile(t, extra, "same")
	writeFile(t, keeper, "edit")
	if err := m.CleanUpPackage(libraryDir, duplicateOf(extra, keeper, 4)); !errors.Is(err, library.ErrCleanupRefused) {
		t.Fatalf("expected a refusal, got %v", err)
	}
	if len(sys.trashed) != 1 {
		t.Fatalf("a refused file reached the recycle bin: %v", sys.trashed)
	}
}

func TestCleanUpPackageNeverFallsBackToTheTwinOfAMissingFile(t *testing.T) {
	m, sys, libraryDir, _ := newManagerWithLibrary(t)
	keeper := filepath.Join(libraryDir, "A.B.1.var.disabled")
	writeFile(t, keeper, "same")

	err := m.CleanUpPackage(libraryDir, duplicateOf(filepath.Join(libraryDir, "A.B.1.var"), keeper, 4))
	if !errors.Is(err, yavamfs.ErrFileNotFound) {
		t.Fatalf("expected ErrFileNotFound, got %v", err)
	}
	if len(sys.trashed) != 0 {
		t.Fatalf("nothing may be deleted for a missing file: %v", sys.trashed)
	}
}

func TestOverlappingCleanupsNeverRemoveEveryCopy(t *testing.T) {
	m, sys, libraryDir, _ := newManagerWithLibrary(t)
	first := filepath.Join(libraryDir, "A.B.1.var")
	second := filepath.Join(libraryDir, "A.B.1.var.disabled")
	writeFile(t, first, "same")
	writeFile(t, second, "same")

	var requests sync.WaitGroup
	for range 10 {
		for _, item := range []models.CleanupItem{duplicateOf(first, second, 4), duplicateOf(second, first, 4)} {
			requests.Add(1)
			go func() {
				defer requests.Done()
				_ = m.CleanUpPackage(libraryDir, item)
			}()
		}
	}
	requests.Wait()
	if len(sys.trashed) != 1 {
		t.Fatalf("expected one copy to stay, deleted %v", sys.trashed)
	}
}

func TestCleanUpPackageStaysInsideTheLibrary(t *testing.T) {
	m, sys, libraryDir, outsideDir := newManagerWithLibrary(t)
	inside := filepath.Join(libraryDir, "A.B.1.var")
	outside := filepath.Join(outsideDir, "A.B.1.var")
	otherLibrary := filepath.Join(filepath.Dir(libraryDir), "library2")
	if err := os.MkdirAll(otherLibrary, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := m.AddLibrary(otherLibrary); err != nil {
		t.Fatal(err)
	}
	elsewhere := filepath.Join(otherLibrary, "A.B.1.var")
	for _, path := range []string{inside, outside, elsewhere} {
		writeFile(t, path, "same")
	}

	attempts := map[string]struct {
		library string
		item    models.CleanupItem
	}{
		"file outside":            {libraryDir, duplicateOf(outside, inside, 4)},
		"file climbing out":       {libraryDir, duplicateOf(libraryDir+`\..\outside\A.B.1.var`, inside, 4)},
		"kept file outside":       {libraryDir, duplicateOf(inside, outside, 4)},
		"kept file in another":    {libraryDir, duplicateOf(inside, elsewhere, 4)},
		"library not configured":  {outsideDir, duplicateOf(outside, "", 4)},
		"library is a sub folder": {filepath.Join(libraryDir, "sub"), duplicateOf(inside, "", 4)},
	}
	for name, attempt := range attempts {
		if err := m.CleanUpPackage(attempt.library, attempt.item); !errors.Is(err, ErrPathNotAllowed) {
			t.Errorf("%s: expected ErrPathNotAllowed, got %v", name, err)
		}
	}
	if len(sys.trashed) != 0 {
		t.Fatalf("nothing may be deleted: %v", sys.trashed)
	}
}
