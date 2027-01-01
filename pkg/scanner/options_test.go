package scanner

import (
	"os"
	"path/filepath"
	"testing"
)

func libraryWithFolders(t *testing.T, files ...string) string {
	t.Helper()
	root := t.TempDir()
	for _, file := range files {
		path := filepath.Join(root, file)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte("x"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return root
}

func TestScanAndCountAgreeOnWhichFoldersAreRead(t *testing.T) {
	root := libraryWithFolders(t, "A.Top.1.var", "sub/A.Deep.1.var", "$RECYCLE.BIN/A.Deleted.1.var")

	for name, test := range map[string]struct {
		options Options
		want    int
	}{
		"with subfolders": {Options{}, 2},
		"top level only":  {Options{TopLevelOnly: true}, 1},
	} {
		packages, complete, err := NewScanner().ScanForPackages(root, test.options)
		if err != nil || !complete {
			t.Fatalf("%s: complete=%v err=%v", name, complete, err)
		}
		count, err := NewScanner().CountPackages(root, test.options)
		if err != nil {
			t.Fatal(err)
		}
		if len(packages) != test.want || count != test.want {
			t.Errorf("%s: scanned %d, counted %d, want %d", name, len(packages), count, test.want)
		}
	}
}
