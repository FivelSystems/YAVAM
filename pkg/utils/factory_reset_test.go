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

func TestEraseDataDirLeavesForeignFiles(t *testing.T) {
	dataDir := t.TempDir()
	t.Setenv(dataDirEnvVar, dataDir)
	own := writeDataFile(t, dataDir, "yavam.db-wal")
	foreign := writeDataFile(t, dataDir, "Creator.Package.1.var")

	if err := EraseDataDir(); err != nil {
		t.Fatalf("EraseDataDir() = %v", err)
	}
	if _, err := os.Stat(own); !os.IsNotExist(err) {
		t.Errorf("own file still exists: %v", err)
	}
	if _, err := os.Stat(foreign); err != nil {
		t.Errorf("a foreign file was erased: %v", err)
	}
}

func TestEraseDataDirRefusesARelativePath(t *testing.T) {
	t.Setenv(dataDirEnvVar, "YAVAM")
	if EraseDataDir() == nil {
		t.Error("a relative data folder must be refused")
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
