package manager

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"yavam/pkg/models"
)

func managerWithFolder(t *testing.T) (*Manager, string) {
	t.Helper()
	m, cleanup := testManagerWithDB(t)
	t.Cleanup(cleanup)
	folder := t.TempDir()
	if err := m.AddLibrary(folder); err != nil {
		t.Fatal(err)
	}
	return m, folder
}

func TestNewLibraryStartsVisibleAndWithoutChangesFromOtherDevices(t *testing.T) {
	m, folder := managerWithFolder(t)
	library, found := m.LibraryAt(filepath.Join(folder, "sub", "A.One.1.var"))
	if !found {
		t.Fatal("library not found")
	}
	if !library.IsVisible || library.IsLocked || library.CanEdit || library.CanDownloadMany || !library.CanDownload || !library.IncludeSubfolders {
		t.Errorf("unexpected defaults: %+v", library)
	}
}

func TestLibraryAtPrefersTheInnermostLibrary(t *testing.T) {
	m, outer := managerWithFolder(t)
	inner := filepath.Join(outer, "inner")
	if err := os.Mkdir(inner, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := m.AddLibrary(inner); err != nil {
		t.Fatal(err)
	}
	if library, _ := m.LibraryAt(filepath.Join(inner, "A.One.1.var")); filepath.Clean(library.Path) != inner {
		t.Errorf("got %s, want %s", library.Path, inner)
	}
	if library, _ := m.LibraryAt(filepath.Join(outer, "inner2", "A.One.1.var")); filepath.Clean(library.Path) != outer {
		t.Errorf("a folder that only shares the start of its name: got %s, want %s", library.Path, outer)
	}
}

func TestUpdateLibraryKeepsValuesInRange(t *testing.T) {
	m, folder := managerWithFolder(t)
	if err := m.UpdateLibrary(models.Library{Path: folder, Label: "  Looks\n ", BundleLimit: 5000, CanDownloadMany: true}); err != nil {
		t.Fatal(err)
	}
	library, _ := m.LibraryAt(folder)
	if library.Label != "Looks" || library.BundleLimit != maxBundleLimit {
		t.Errorf("got %q and %d", library.Label, library.BundleLimit)
	}
	if library.CanDownloadMany {
		t.Error("downloading many needs downloading")
	}
	if err := m.UpdateLibrary(models.Library{Path: folder, Label: strings.Repeat("a", maxLibraryLabelLength+1)}); err == nil {
		t.Error("a name that is too long was accepted")
	}
}

func TestLibraryPassword(t *testing.T) {
	m, folder := managerWithFolder(t)
	if err := m.SetLibraryPassword(folder, "abc"); !errors.Is(err, ErrLibraryPasswordTooShort) {
		t.Errorf("short password: %v", err)
	}
	if err := m.SetLibraryPassword(folder, strings.Repeat("a", maxLibraryPasswordBytes+1)); !errors.Is(err, ErrLibraryPasswordTooLong) {
		t.Errorf("long password: %v", err)
	}
	if m.LibraryPasswordMatches(folder, "") {
		t.Error("a library without a password must match nothing")
	}
	if err := m.SetLibraryPassword(folder, "right one"); err != nil {
		t.Fatal(err)
	}
	if !m.LibraryPasswordMatches(folder, "right one") || m.LibraryPasswordMatches(folder, "wrong one") {
		t.Error("the password is not checked")
	}
	if err := m.SetLibraryPassword(folder, ""); err != nil {
		t.Fatal(err)
	}
	if library, _ := m.LibraryAt(folder); library.HasPassword {
		t.Error("the password was not removed")
	}
}

func TestMoveLibraryNeedsAReadableFolder(t *testing.T) {
	m, folder := managerWithFolder(t)
	for _, target := range []string{"relative", filepath.Join(folder, "missing")} {
		if err := m.MoveLibrary(folder, target); !errors.Is(err, ErrNotAFolder) {
			t.Errorf("%s: got %v, want ErrNotAFolder", target, err)
		}
	}
	target := t.TempDir()
	if err := m.MoveLibrary(folder, target); err != nil {
		t.Fatal(err)
	}
	if m.IsConfiguredLibrary(folder) || !m.IsConfiguredLibrary(target) {
		t.Error("the library did not move")
	}
}
