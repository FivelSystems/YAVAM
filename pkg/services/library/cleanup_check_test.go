package library

import (
	"archive/zip"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"yavam/pkg/models"
)

func writeCleanupFile(t *testing.T, dir, name, content string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func writeCleanupPackage(t *testing.T, dir, name, meta string) string {
	t.Helper()
	path := filepath.Join(dir, name)
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	archive := zip.NewWriter(file)
	entry, err := archive.Create("meta.json")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := entry.Write([]byte(meta)); err != nil {
		t.Fatal(err)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	return path
}

func cleanupItem(t *testing.T, kind models.CleanupKind, path, keeper string) models.CleanupItem {
	t.Helper()
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	return models.CleanupItem{FilePath: path, Kind: kind, Size: info.Size(), KeeperPath: keeper}
}

func assertRefused(t *testing.T, item models.CleanupItem, reason string) {
	t.Helper()
	err := VerifyCleanup(item)
	if !errors.Is(err, ErrCleanupRefused) || !strings.Contains(err.Error(), reason) {
		t.Fatalf("expected a refusal mentioning %q, got %v", reason, err)
	}
}

func assertAccepted(t *testing.T, item models.CleanupItem) {
	t.Helper()
	if err := VerifyCleanup(item); err != nil {
		t.Fatalf("expected no objection, got %v", err)
	}
}

func TestVerifyCleanupDuplicate(t *testing.T) {
	dir := t.TempDir()
	copyInRoot := writeCleanupFile(t, dir, "A.B.1.var", "same content")
	copyInFolder := writeCleanupFile(t, dir, "looks/A.B.1.var", "same content")
	otherContent := writeCleanupFile(t, dir, "other/A.B.1.var", "SAME CONTENT")

	assertAccepted(t, cleanupItem(t, models.CleanupDuplicate, copyInRoot, copyInFolder))
	assertAccepted(t, cleanupItem(t, models.CleanupDuplicate, copyInRoot, ""))
	assertRefused(t, cleanupItem(t, models.CleanupDuplicate, copyInRoot, otherContent), "contents differ")
	assertRefused(t, cleanupItem(t, models.CleanupDuplicate, copyInRoot, copyInRoot), "same file")
	assertRefused(t, cleanupItem(t, models.CleanupDuplicate, copyInRoot, filepath.Join(dir, "gone.var")), "is gone")
}

func TestVerifyCleanupComparesBeyondOneBuffer(t *testing.T) {
	dir := t.TempDir()
	long := strings.Repeat("x", compareBufferBytes)
	first := writeCleanupFile(t, dir, "A.B.1.var", long+"1")
	second := writeCleanupFile(t, dir, "sub/A.B.1.var", long+"2")
	twin := writeCleanupFile(t, dir, "twin/A.B.1.var", long+"1")

	assertRefused(t, cleanupItem(t, models.CleanupDuplicate, first, second), "contents differ")
	assertAccepted(t, cleanupItem(t, models.CleanupDuplicate, first, twin))
}

func TestVerifyCleanupObsolete(t *testing.T) {
	dir := t.TempDir()
	old := writeCleanupPackage(t, dir, "A.B.1.var", `{"creatorName":"A","packageName":"B"}`)
	newer := writeCleanupPackage(t, dir, "A.B.2.var", `{"creatorName":"A","packageName":"B"}`)
	stranger := writeCleanupPackage(t, dir, "A.C.3.var", `{"creatorName":"A","packageName":"C"}`)
	broken := writeCleanupFile(t, dir, "A.B.9.var", "not an archive")

	assertAccepted(t, cleanupItem(t, models.CleanupObsolete, old, newer))
	assertRefused(t, cleanupItem(t, models.CleanupObsolete, newer, old), "no newer version")
	assertRefused(t, cleanupItem(t, models.CleanupObsolete, old, stranger), "different package")
	assertRefused(t, cleanupItem(t, models.CleanupObsolete, old, broken), "cannot be read")
}

func TestVerifyCleanupCorrupt(t *testing.T) {
	dir := t.TempDir()
	broken := writeCleanupFile(t, dir, "A.B.1.var", "not an archive")
	empty := writeCleanupFile(t, dir, "A.B.3.var", "")
	healthy := writeCleanupPackage(t, dir, "A.B.2.var", `{}`)

	assertAccepted(t, cleanupItem(t, models.CleanupCorrupt, broken, ""))
	assertAccepted(t, cleanupItem(t, models.CleanupCorrupt, empty, ""))
	assertRefused(t, cleanupItem(t, models.CleanupCorrupt, healthy, ""), "can be read now")
}

func TestVerifyCleanupRejectsWhatTheScanDidNotSee(t *testing.T) {
	dir := t.TempDir()
	grown := cleanupItem(t, models.CleanupCorrupt, writeCleanupFile(t, dir, "A.B.1.var", "partial"), "")
	grown.Size--
	assertRefused(t, grown, "changed since")

	assertRefused(t, cleanupItem(t, models.CleanupCorrupt, writeCleanupFile(t, dir, "notes.txt", "x"), ""), "not a package")
	assertRefused(t, cleanupItem(t, "something", writeCleanupFile(t, dir, "A.B.2.var", "x"), ""), "unknown")

	missing := models.CleanupItem{FilePath: filepath.Join(dir, "A.B.3.var"), Kind: models.CleanupCorrupt}
	if err := VerifyCleanup(missing); !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("expected a missing file to be reported as such, got %v", err)
	}
}
