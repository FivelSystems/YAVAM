package manager

import (
	"bytes"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

func TestAddedFilesAreAnnouncedTogether(t *testing.T) {
	m, first, second := twoLibraries(t)
	changed := make(chan string, 16)
	m.OnLibraryChanged = func(path string) { changed <- filepath.Clean(path) }
	outside := t.TempDir()

	for _, name := range []string{"B.One.1.var", "B.Two.1.var"} {
		source := writePackageFile(t, filepath.Join(outside, name), `{"creatorName":"B","packageName":"Added"}`)
		if _, err := m.InstallPackage([]string{source}, second, nil); err != nil {
			t.Fatal(err)
		}
	}
	select {
	case path := <-changed:
		if path != second {
			t.Errorf("changed %s, want %s", path, second)
		}
	case <-time.After(jobWaitLimit):
		t.Fatal("nobody was told about the added files")
	}
	if got := indexedFiles(t, m, second); !slices.Equal(got, []string{"B.One.1.var", "B.Two.1.var"}) {
		t.Errorf("index after adding: %v", got)
	}
	if got := indexedFiles(t, m, first); len(got) != 2 {
		t.Errorf("another library changed: %v", got)
	}
	time.Sleep(2 * addedFilesDelay)
	if len(changed) != 0 {
		t.Errorf("announced %d times too often", len(changed))
	}
}

func TestAddingNeverReplacesAFile(t *testing.T) {
	m, first, _ := twoLibraries(t)
	source := writePackageFile(t, filepath.Join(t.TempDir(), "A.Look.1.var"), `{"creatorName":"A","packageName":"Other"}`)
	existing := filepath.Join(first, "A.Look.1.var")
	before, readErr := os.ReadFile(existing)
	if readErr != nil {
		t.Fatal(readErr)
	}
	if _, err := m.InstallPackage([]string{source}, first, nil); err == nil {
		t.Error("adding a file that exists must be refused")
	}
	if after, err := os.ReadFile(existing); err != nil || !bytes.Equal(after, before) {
		t.Error("the file in the library was replaced")
	}
}
