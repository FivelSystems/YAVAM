package manager

import (
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"

	"yavam/pkg/database"
	"yavam/pkg/gamefolder"
	"yavam/pkg/models"
	"yavam/pkg/utils"
)

const (
	maxLibraryLabelLength    = 60
	minLibraryPasswordLength = 4
	maxLibraryPasswordBytes  = 72 // bcrypt ignores what comes after
	minBundleLimit           = 1
	maxBundleLimit           = 999
)

var (
	errNoDatabase = errors.New("database not available")

	ErrLibraryPasswordTooShort = fmt.Errorf("use at least %d characters", minLibraryPasswordLength)
	ErrLibraryPasswordTooLong  = errors.New("this password is too long")
	ErrNotAFolder              = errors.New("this is not a folder that YAVAM can read")
)

// Libraries returns every configured library with its settings, in the chosen order.
func (m *Manager) Libraries() []models.Library {
	rows := m.libraryRows()
	libraries := make([]models.Library, 0, len(rows))
	for _, row := range rows {
		libraries = append(libraries, toLibrary(row))
	}
	return libraries
}

func (m *Manager) libraryRows() []database.LibraryRow {
	if m.db == nil {
		return nil
	}
	rows, err := m.db.GetLibraries()
	if err != nil {
		log.Printf("[Manager] Could not read the libraries: %v", err)
		return nil
	}
	return rows
}

func toLibrary(row database.LibraryRow) models.Library {
	return models.Library{
		Path:                     row.Path,
		Label:                    row.Label,
		IncludeSubfolders:        row.IncludeSubfolders,
		IsVisible:                row.IsPublic && row.AllowView,
		IsLocked:                 row.IsLocked,
		HasPassword:              row.PasswordHash != "",
		CanEdit:                  row.AllowWrite,
		CanDownload:              row.AllowDownload,
		CanDownloadMany:          row.AllowDownload && row.AllowBulkDL,
		HasBundleLimit:           row.BundleLimitEnabled,
		BundleLimit:              row.BundleMaxPackages,
		BundleCountsDependencies: row.BundleCountDeps,
		LastScannedAt:            row.LastScannedAt,
	}
}

// LibraryAt returns the innermost library that holds path.
func (m *Manager) LibraryAt(path string) (models.Library, bool) {
	best, found := models.Library{}, false
	for _, library := range m.Libraries() {
		if utils.IsInsideFolder(path, library.Path) && (!found || len(library.Path) > len(best.Path)) {
			best, found = library, true
		}
	}
	return best, found
}

// UpdateLibrary stores the name and the permissions of library.Path. The folder
// and the password are changed with MoveLibrary and SetLibraryPassword.
func (m *Manager) UpdateLibrary(library models.Library) error {
	if m.db == nil {
		return errNoDatabase
	}
	label := strings.TrimSpace(utils.PrintableText(library.Label))
	if utf8.RuneCountInString(label) > maxLibraryLabelLength {
		return fmt.Errorf("use a name of %d characters or fewer", maxLibraryLabelLength)
	}
	return m.db.UpdateLibrarySettings(database.LibraryRow{
		Path:               library.Path,
		Label:              label,
		IsPublic:           library.IsVisible,
		IsLocked:           library.IsLocked,
		AllowWrite:         library.CanEdit,
		AllowDownload:      library.CanDownload,
		AllowBulkDL:        library.CanDownload && library.CanDownloadMany,
		BundleLimitEnabled: library.HasBundleLimit,
		BundleMaxPackages:  min(max(library.BundleLimit, minBundleLimit), maxBundleLimit),
		BundleCountDeps:    library.BundleCountsDependencies,
		IncludeSubfolders:  library.IncludeSubfolders,
	})
}

// SetLibraryPassword gives a library its own password; an empty one removes it.
func (m *Manager) SetLibraryPassword(path, password string) error {
	if m.db == nil {
		return errNoDatabase
	}
	if password == "" {
		return m.db.SetLibraryPasswordHash(path, "")
	}
	if utf8.RuneCountInString(password) < minLibraryPasswordLength {
		return ErrLibraryPasswordTooShort
	}
	if len(password) > maxLibraryPasswordBytes {
		return ErrLibraryPasswordTooLong
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	return m.db.SetLibraryPasswordHash(path, string(hash))
}

// LibraryPasswordMatches reports whether password is the library's own one.
func (m *Manager) LibraryPasswordMatches(path, password string) bool {
	target := utils.CanonPath(path)
	for _, row := range m.libraryRows() {
		if utils.CanonPath(row.Path) == target && row.PasswordHash != "" {
			return bcrypt.CompareHashAndPassword([]byte(row.PasswordHash), []byte(password)) == nil
		}
	}
	return false
}

// MoveLibrary makes a library read another folder. No file is moved.
func (m *Manager) MoveLibrary(from, to string) error {
	if m.db == nil {
		return errNoDatabase
	}
	if m.Jobs.Uses(from) {
		return ErrLibraryBusy
	}
	if err := requireFolder(to); err != nil {
		return err
	}
	if err := gamefolder.Refusal(to); err != nil {
		return err
	}
	if err := m.db.MoveLibrary(from, filepath.Clean(to)); err != nil {
		return err
	}
	m.scans.cancelScansOf(from)
	return nil
}

func requireFolder(path string) error {
	if !filepath.IsAbs(path) {
		return ErrNotAFolder
	}
	if _, err := os.ReadDir(path); err != nil {
		return ErrNotAFolder
	}
	return nil
}

// FamiliesIn returns the package families ("creator.name", lower-cased) that the
// named libraries hold.
func (m *Manager) FamiliesIn(libraries []models.Library) (map[string]bool, error) {
	if m.db == nil {
		return map[string]bool{}, nil
	}
	wanted := make(map[string]bool, len(libraries))
	for _, library := range libraries {
		wanted[utils.CanonPath(library.Path)] = true
	}
	var ids []int64
	for _, row := range m.libraryRows() {
		if wanted[utils.CanonPath(row.Path)] {
			ids = append(ids, row.ID)
		}
	}
	return m.db.FamiliesInLibraries(ids)
}

// reindex updates the index for single files. If that fails, the index no longer
// counts as complete, and the next scan puts it right.
func (m *Manager) reindex(libraryPath string, paths []string) {
	if err := m.library.Reindex(libraryPath, paths); err != nil {
		log.Printf("[Manager] Could not update the index after a change: %v", err)
		m.distrustIndex(libraryPath)
	}
}

func (m *Manager) distrustIndex(libraryPath string) {
	if m.db == nil {
		return
	}
	id, found, err := m.db.LibraryID(libraryPath)
	if err == nil && found {
		err = m.db.MarkLibraryScanned(id, 0)
	}
	if err != nil {
		log.Printf("[Manager] Could not mark the library as not scanned: %v", err)
	}
}
