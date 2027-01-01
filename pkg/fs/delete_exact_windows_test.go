package fs

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestDeleteExactToTrashLeavesTheTwinAlone(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "A.B.1.var")
	twin := missing + ".disabled"
	if err := os.WriteFile(twin, []byte("keep"), 0o644); err != nil {
		t.Fatal(err)
	}
	system := &WindowsFileSystem{}

	if err := system.DeleteExactToTrash(missing); !errors.Is(err, ErrFileNotFound) {
		t.Fatalf("expected ErrFileNotFound, got %v", err)
	}
	if _, err := os.Stat(twin); err != nil {
		t.Fatalf("the twin must stay: %v", err)
	}

	if err := system.DeleteToTrash(missing); err != nil {
		t.Fatalf("an ordinary delete follows a toggled package: %v", err)
	}
	if _, err := os.Stat(twin); !os.IsNotExist(err) {
		t.Fatalf("expected the toggled package to be deleted, got %v", err)
	}
}
