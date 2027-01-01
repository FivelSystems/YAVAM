package manager

import (
	"errors"
	"fmt"
	"io/fs"
	"path/filepath"

	yavamfs "yavam/pkg/fs"
	"yavam/pkg/models"
	"yavam/pkg/services/library"
	"yavam/pkg/utils"
)

// CleanUpPackage sends one file that Cleanup suggested to the recycle bin, after
// verifying on disk that the suggestion still holds. The file and the one kept
// instead must both be in libraryPath, which must be a configured library.
//
// Only the exact file is deleted: the enabled or disabled twin that DeleteToTrash
// falls back to may be the copy to keep.
func (m *Manager) CleanUpPackage(libraryPath string, item models.CleanupItem) error {
	if !m.IsConfiguredLibrary(libraryPath) {
		return ErrPathNotAllowed
	}
	paths := []string{item.FilePath}
	if item.KeeperPath != "" {
		paths = append(paths, item.KeeperPath)
	}
	for _, path := range paths {
		if holder, ok := m.ResolveLibrary(path); !ok || utils.CanonPath(holder) != utils.CanonPath(libraryPath) {
			return ErrPathNotAllowed
		}
	}

	m.cleanupMu.Lock()
	defer m.cleanupMu.Unlock()
	if err := library.VerifyCleanup(item); err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return fmt.Errorf("%w: %s", yavamfs.ErrFileNotFound, filepath.Base(item.FilePath))
		}
		return err
	}
	return m.system.DeleteExactToTrash(item.FilePath)
}
