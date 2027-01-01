package database

import (
	"database/sql"
	"errors"
	"testing"

	"yavam/pkg/utils"
)

func onlyLibrary(t *testing.T, db *DB) LibraryRow {
	t.Helper()
	libraries, err := db.GetLibraries()
	if err != nil {
		t.Fatal(err)
	}
	if len(libraries) != 1 {
		t.Fatalf("got %d libraries, want 1", len(libraries))
	}
	return libraries[0]
}

func TestUpgradeKeepsChangesAllowedInExistingLibrariesOnly(t *testing.T) {
	path := databaseAtSchema(t, 3)
	older, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := older.Exec("INSERT INTO libraries (path) VALUES ('C:/Existing')"); err != nil {
		t.Fatal(err)
	}
	older.Close()

	db, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	before, err := db.GetLibraries()
	if err != nil {
		t.Fatal(err)
	}
	if len(before) == 0 {
		t.Fatal("the older database should hold a library")
	}
	for _, library := range before {
		if !library.AllowWrite || library.IsLocked || !library.IncludeSubfolders || library.LastScannedAt != 0 {
			t.Errorf("existing library changed its behaviour: %+v", library)
		}
	}

	const added = "C:/AddedLater"
	if err := db.UpsertLibrary(added); err != nil {
		t.Fatal(err)
	}
	after, err := db.GetLibraries()
	if err != nil {
		t.Fatal(err)
	}
	for _, library := range after {
		if utils.CanonPath(library.Path) == utils.CanonPath(added) && library.AllowWrite {
			t.Error("a new library must start without changes from other devices")
		}
	}
}

func TestMoveLibraryKeepsSettingsAndDistrustsTheIndex(t *testing.T) {
	db := tempDB(t)
	if err := db.UpsertLibrary("C:/Old"); err != nil {
		t.Fatal(err)
	}
	library := onlyLibrary(t, db)
	library.Label, library.IsLocked = "Mine", true
	if err := db.UpdateLibrarySettings(library); err != nil {
		t.Fatal(err)
	}
	if err := db.SetLibraryPasswordHash("C:/Old", "hash"); err != nil {
		t.Fatal(err)
	}
	if err := db.MarkLibraryScanned(library.ID, 1234); err != nil {
		t.Fatal(err)
	}

	if err := db.MoveLibrary("C:/Old", "C:/New"); err != nil {
		t.Fatal(err)
	}
	moved := onlyLibrary(t, db)
	if moved.ID != library.ID || moved.Path != "C:/New" || moved.Label != "Mine" || !moved.IsLocked || moved.PasswordHash != "hash" {
		t.Errorf("settings were lost: %+v", moved)
	}
	if moved.LastScannedAt != 0 {
		t.Error("the index of another folder must not count as complete")
	}
}

func TestMoveLibraryRefusesAFolderThatIsAlreadyALibrary(t *testing.T) {
	db := tempDB(t)
	for _, path := range []string{"C:/One", "C:/Two"} {
		if err := db.UpsertLibrary(path); err != nil {
			t.Fatal(err)
		}
	}
	if err := db.MoveLibrary("C:/One", "c:/two"); !errors.Is(err, ErrLibraryExists) {
		t.Fatalf("got %v, want ErrLibraryExists", err)
	}
}

func TestChangingAnUnknownLibraryIsAnError(t *testing.T) {
	db := tempDB(t)
	for name, err := range map[string]error{
		"settings": db.UpdateLibrarySettings(LibraryRow{Path: "C:/Nowhere"}),
		"password": db.SetLibraryPasswordHash("C:/Nowhere", "hash"),
		"move":     db.MoveLibrary("C:/Nowhere", "C:/Else"),
	} {
		if !errors.Is(err, ErrLibraryNotFound) {
			t.Errorf("%s: got %v, want ErrLibraryNotFound", name, err)
		}
	}
}
