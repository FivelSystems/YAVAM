package utils

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func writeDataFile(t *testing.T, dir, name string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("data"), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestEraseDataDirRemovesOnlyTheDataFolder(t *testing.T) {
	parent := t.TempDir()
	dataDir := filepath.Join(parent, "YAVAM")
	t.Setenv(dataDirEnvVar, dataDir)
	writeDataFile(t, dataDir, "yavam.db")
	writeDataFile(t, dataDir, "thumbnails/a.jpg")
	neighbour := writeDataFile(t, parent, "AddonPackages/Creator.Package.1.var")

	if err := EraseDataDir(); err != nil {
		t.Fatalf("EraseDataDir() = %v", err)
	}
	if _, err := os.Stat(dataDir); !os.IsNotExist(err) {
		t.Errorf("data folder still exists: %v", err)
	}
	if _, err := os.Stat(neighbour); err != nil {
		t.Errorf("a file outside the data folder was touched: %v", err)
	}
}

func TestEraseWithRetryWaitsForAnOpenFile(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "YAVAM")
	file, err := os.Open(writeDataFile(t, dir, "application.log"))
	if err != nil {
		t.Fatal(err)
	}
	time.AfterFunc(50*time.Millisecond, func() { file.Close() })

	if err := eraseWithRetry(dir, 100, 10*time.Millisecond); err != nil {
		t.Errorf("eraseWithRetry() = %v, want success once the file is closed", err)
	}
}
