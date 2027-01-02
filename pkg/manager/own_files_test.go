package manager

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"yavam/pkg/services/ownfiles"
)

func writeOwnFile(t *testing.T, path, content string) string {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

// managerWithGame has one library, which is AddonPackages of a game with a scene.
func managerWithGame(t *testing.T) (m *Manager, root, game, scene string) {
	t.Helper()
	m, cleanup := testManagerWithDB(t)
	t.Cleanup(cleanup)
	m.ownFiles = ownfiles.NewService(m.db, m.usageChanged)
	t.Cleanup(m.ownFiles.Close)
	root = t.TempDir()
	game = filepath.Join(root, "Game")
	if err := m.AddLibrary(makeGame(t, game)); err != nil {
		t.Fatal(err)
	}
	return m, root, game, writeOwnFile(t, filepath.Join(game, "Saves", "scene", "Evening.json"), `"A.Hair.3:/x"`)
}

func foldersOf(t *testing.T, m *Manager) []ownfiles.Folder {
	t.Helper()
	folders, err := m.RetryOwnFiles()
	if err != nil {
		t.Fatal(err)
	}
	return folders
}

func TestOwnFilesCanBeTurnedOffPerGame(t *testing.T) {
	m, _, game, _ := managerWithGame(t)
	if folders := foldersOf(t, m); len(folders) != 1 || folders[0].State != ownfiles.Done || folders[0].Files != 1 || folders[0].IsLoose || len(folders[0].Libraries) != 1 {
		t.Fatalf("on by default: %+v", folders)
	}
	if err := m.ReadOwnFiles(game, false); err != nil {
		t.Fatal(err)
	}
	if folders := foldersOf(t, m); len(folders) != 1 || folders[0].State != ownfiles.Off || folders[0].Files != 0 {
		t.Errorf("turned off: %+v", folders)
	}
	if state := m.ownFiles.Snapshot(m.GetLibraries()).State; state != ownfiles.Off {
		t.Errorf("state %s", state)
	}
	if err := m.ReadOwnFiles(game, true); err != nil {
		t.Fatal(err)
	}
	if folders := foldersOf(t, m); folders[0].State != ownfiles.Done {
		t.Errorf("turned on again: %+v", folders)
	}
}

func TestFolderWithOnlyOwnFiles(t *testing.T) {
	m, root, _, _ := managerWithGame(t)
	backup := filepath.Join(root, "Backup")
	writeOwnFile(t, filepath.Join(backup, "Saves", "scene", "Old.json"), `"A.Hair.1:/x"`)
	if err := m.ReadOwnFiles(backup, true); !errors.Is(err, ErrNotOwnFiles) {
		t.Errorf("without Custom: %v", err)
	}
	if err := os.Mkdir(filepath.Join(backup, "Custom"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := m.ReadOwnFiles(backup, true); err != nil {
		t.Fatal(err)
	}
	folders := foldersOf(t, m)
	if len(folders) != 2 || !folders[1].IsLoose || folders[1].Path != backup || folders[1].Files != 1 {
		t.Fatalf("%+v", folders)
	}

	if err := m.AddLibrary(backup); err != nil {
		t.Fatal(err)
	}
	if folders := foldersOf(t, m); len(folders) != 1 {
		t.Errorf("a library is not read as own files as well: %+v", folders)
	}
	if err := m.ReadOwnFiles(backup, true); !errors.Is(err, ErrIsLibrary) {
		t.Errorf("a library as own files: %v", err)
	}
}

func TestGameWithoutALibraryCanBeRead(t *testing.T) {
	m, root, _, _ := managerWithGame(t)
	other := filepath.Join(root, "Other")
	packages := makeGame(t, other)
	if err := m.ReadOwnFiles(other, true); err != nil {
		t.Fatal(err)
	}
	if folders := foldersOf(t, m); len(folders) != 2 || !folders[1].IsLoose {
		t.Fatalf("%+v", folders)
	}
	if err := m.AddLibrary(packages); err != nil {
		t.Fatal(err)
	}
	if folders := foldersOf(t, m); len(folders) != 2 || folders[1].IsLoose || folders[1].State != ownfiles.Done {
		t.Errorf("once its packages are a library: %+v", folders)
	}
}

func TestPicturesOnlyOfOwnFilesThatWereRead(t *testing.T) {
	m, root, game, scene := managerWithGame(t)
	writeOwnFile(t, filepath.Join(game, "Saves", "scene", "Evening.jpg"), "picture")
	secret := writeOwnFile(t, filepath.Join(root, "Secret.json"), `{}`)
	writeOwnFile(t, filepath.Join(root, "Secret.jpg"), "private")
	bare := writeOwnFile(t, filepath.Join(game, "Saves", "scene", "Bare.json"), `"A.Hair.3:/x"`)
	foldersOf(t, m)

	if picture, err := m.OwnFilePicture(scene); err != nil || string(picture) != "picture" {
		t.Errorf("%q, %v", picture, err)
	}
	for name, path := range map[string]string{
		"without a picture": bare, "another file": secret, "a way out": filepath.Join(game, "Saves") + `\..\..\Secret.json`, "nothing": "",
	} {
		if picture, err := m.OwnFilePicture(path); !errors.Is(err, ErrNoPicture) {
			t.Errorf("%s: %q, %v", name, picture, err)
		}
	}
}
