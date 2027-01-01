package utils

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

const (
	eraseAttempts   = 10
	eraseRetryDelay = time.Second
)

// ownDataFiles match what YAVAM writes in its data folder, with the temporary and
// companion files next to them. Keep it complete: a reset leaves the rest alone.
var ownDataFiles = []string{"yavam.db*", "config.json*", "auth.json*", "activity.json*", "application.log*", "thumbnails"}

// EraseDataDir deletes everything YAVAM keeps about its user. Call it before this
// process opens the log or the database: Windows refuses to delete open files. It
// retries because the previous process may still be closing its own.
//
// Only YAVAM's own files go, since YAVAM_DATA_DIR may name a folder with others in it.
func EraseDataDir() error {
	dir := DataDir()
	if !filepath.IsAbs(dir) {
		return fmt.Errorf("data folder %q is not an absolute path", dir)
	}
	os.RemoveAll(LegacyLogsDir())
	return eraseWithRetry(dir, eraseAttempts, eraseRetryDelay)
}

func eraseWithRetry(dir string, attempts int, delay time.Duration) error {
	var err error
	for attempt := 1; attempt <= attempts; attempt++ {
		if err = eraseOwnFiles(dir); err == nil {
			os.Remove(dir) // succeeds only when nothing else is in it
			return nil
		}
		if attempt < attempts {
			time.Sleep(delay)
		}
	}
	return err
}

func eraseOwnFiles(dir string) error {
	entries, err := os.ReadDir(dir)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	var failures []error
	for _, entry := range entries {
		if isOwnDataFile(entry.Name()) {
			failures = append(failures, os.RemoveAll(filepath.Join(dir, entry.Name())))
		}
	}
	return errors.Join(failures...)
}

func isOwnDataFile(name string) bool {
	for _, pattern := range ownDataFiles {
		if matches, _ := filepath.Match(pattern, name); matches {
			return true
		}
	}
	return false
}
