package manager

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"yavam/pkg/gamefolder"
	"yavam/pkg/services/actions"
)

// makeGame puts a game into folder, as if it was installed after the library was added.
func makeGame(t *testing.T, folder string) (packages string) {
	t.Helper()
	packages = filepath.Join(folder, "AddonPackages")
	for _, path := range []string{packages, filepath.Join(folder, "Custom"), filepath.Join(folder, "Saves")} {
		if err := os.MkdirAll(path, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	return packages
}

func TestPauseOf(t *testing.T) {
	for name, test := range map[string]struct {
		library  string // inside the folder around the game
		want     gamefolder.Kind
		isPaused bool
	}{
		"the game":            {"games/vam", gamefolder.Game, true},
		"its own files":       {"games/vam/Saves", gamefolder.Content, true},
		"right around it":     {"games", gamefolder.Above, true},
		"further up":          {".", gamefolder.Above, true},
		"its packages":        {"games/vam/AddonPackages", gamefolder.Fine, false},
		"elsewhere in a game": {"games/vam/Archive", gamefolder.Fine, false},
	} {
		t.Run(name, func(t *testing.T) {
			m, cleanup := testManagerWithDB(t)
			t.Cleanup(cleanup)
			root := t.TempDir()
			library := filepath.Join(root, test.library)
			if err := os.MkdirAll(library, 0o755); err != nil {
				t.Fatal(err)
			}
			if err := m.AddLibrary(library); err != nil {
				t.Fatal(err)
			}
			packages := makeGame(t, filepath.Join(root, "games", "vam"))
			file := filepath.Join(packages, "A.Look.1.var")
			writePackageFile(t, file, `{"creatorName":"A","packageName":"Look"}`)
			m.packageFilesChanged([]string{file})

			got := m.PauseOf(library)
			if got.Kind != test.want || got.IsRefused != test.isPaused {
				t.Errorf("%+v", got)
			}
			if test.isPaused && filepath.Clean(got.Suggestion) != packages {
				t.Errorf("suggests %q, want %q", got.Suggestion, packages)
			}
		})
	}
}

func TestNothingIsAddedToAPausedLibrary(t *testing.T) {
	m, folder := managerWithFolder(t)
	source := t.TempDir()
	if err := m.AddLibrary(source); err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(source, "A.Look.1.var")
	writePackageFile(t, file, `{"creatorName":"A","packageName":"Look"}`)
	m.packageFilesChanged([]string{file})
	request := actions.Request{Mode: actions.Install, Paths: []string{file}, Targets: []string{folder}}
	before, err := m.PlanAction(m.HostViewer(), request)
	if err != nil || before.Rows[0].Copies[0].State != actions.Run {
		t.Fatalf("before the game is there: %+v, %v", before, err)
	}
	key := before.Rows[0].Copies[0].Key
	makeGame(t, folder)

	plan, err := m.PlanAction(m.HostViewer(), request)
	if err != nil || plan.Rows[0].Copies[0].State != actions.Locked || plan.Rows[0].Copies[0].Reason != actions.AddingPaused {
		t.Errorf("plan: %+v, %v", plan.Rows[0].Copies[0], err)
	}
	if _, err := m.StartAction(m.HostViewer(), request, []string{key}, nil); !errors.Is(err, ErrNothingToDo) {
		t.Errorf("a plan confirmed before: %v", err)
	}
	if _, err := m.InstallPackage([]string{file}, folder, nil); !errors.Is(err, ErrAddingPaused) {
		t.Errorf("dropped files: %v", err)
	}
	if _, err := m.CopyPackagesToLibrary([]string{file}, folder, true, nil); !errors.Is(err, ErrAddingPaused) {
		t.Errorf("copying: %v", err)
	}
	if _, err := os.Stat(filepath.Join(folder, "A.Look.1.var")); !os.IsNotExist(err) {
		t.Errorf("something was added: %v", err)
	}
}
