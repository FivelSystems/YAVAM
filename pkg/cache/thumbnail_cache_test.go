package cache

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestThumbnailCacheHas(t *testing.T) {
	tc, err := NewThumbnailCache(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	modTime := time.Unix(1700000000, 0)
	const pkgPath = "lib/creator.pkg.1.var"
	const size = int64(1234)

	if tc.Has(pkgPath, modTime, size) {
		t.Fatal("Has reported a hit on an empty cache")
	}
	if err := tc.Set(pkgPath, modTime, size, []byte("thumb")); err != nil {
		t.Fatal(err)
	}
	if !tc.Has(pkgPath, modTime, size) {
		t.Error("Has missed an entry that was just stored")
	}
	if tc.Has(pkgPath, modTime.Add(time.Second), size) {
		t.Error("Has hit after modification time changed")
	}
	if tc.Has(pkgPath, modTime, size+1) {
		t.Error("Has hit after size changed")
	}
}

func TestThumbnailCacheClearReportsWhatIsLeft(t *testing.T) {
	dir := t.TempDir()
	tc, err := NewThumbnailCache(dir)
	if err != nil {
		t.Fatal(err)
	}
	removable, inUse := filepath.Join(dir, "a.jpg"), filepath.Join(dir, "b.jpg")
	for _, path := range []string{removable, inUse} {
		if err := os.WriteFile(path, []byte("thumb"), 0644); err != nil {
			t.Fatal(err)
		}
	}
	open, err := os.Open(inUse)
	if err != nil {
		t.Fatal(err)
	}
	err = tc.Clear()
	open.Close()
	if err == nil {
		t.Skip("this system removes files that are open")
	}
	if !strings.HasPrefix(err.Error(), "1 saved images could not be removed") {
		t.Errorf("unexpected error: %v", err)
	}
	if _, err := os.Stat(removable); !os.IsNotExist(err) {
		t.Error("a file that could be removed was left")
	}
	if err := tc.Clear(); err != nil {
		t.Errorf("clearing after the file was released: %v", err)
	}
}
