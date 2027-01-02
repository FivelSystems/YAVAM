package database

import (
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"strings"

	"yavam/pkg/utils"
)

// ErrLibraryNotFound is returned when a change names a library that is not configured.
var ErrLibraryNotFound = errors.New("library not found")

// ErrLibraryExists is returned when a library would move onto another one.
var ErrLibraryExists = errors.New("this folder is already one of your libraries")

func (db *DB) changeLibrary(query string, args ...any) error {
	result, err := db.conn.Exec(query, args...)
	if err != nil {
		return err
	}
	if changed, err := result.RowsAffected(); err == nil && changed == 0 {
		return ErrLibraryNotFound
	}
	return nil
}

// UpdateLibrarySettings stores the name and the permissions of the library at
// settings.Path. The password, the folder and the order have their own methods.
func (db *DB) UpdateLibrarySettings(settings LibraryRow) error {
	return db.changeLibrary(`
		UPDATE libraries SET
			label = ?, is_public = ?, is_locked = ?, allow_view = 1, allow_write = ?,
			allow_download = ?, allow_bulk_dl = ?, bundle_limit_enabled = ?,
			bundle_max_packages = ?, bundle_count_deps = ?, include_subfolders = ?
		WHERE path_norm = ?`,
		settings.Label, settings.IsPublic, settings.IsLocked, settings.AllowWrite,
		settings.AllowDownload, settings.AllowBulkDL, settings.BundleLimitEnabled,
		settings.BundleMaxPackages, settings.BundleCountDeps, settings.IncludeSubfolders,
		utils.CanonPath(settings.Path),
	)
}

// SetLibraryPasswordHash stores the library's own password; an empty hash removes it.
func (db *DB) SetLibraryPasswordHash(path, hash string) error {
	return db.changeLibrary(`UPDATE libraries SET password_hash = ? WHERE path_norm = ?`, hash, utils.CanonPath(path))
}

// MoveLibrary points the library at another folder, keeping its settings and its
// place in the list. Its index stays too, but no longer counts as complete.
func (db *DB) MoveLibrary(from, to string) error {
	target := utils.CanonPath(to)
	if target != utils.CanonPath(from) {
		var id int64
		err := db.conn.QueryRow(`SELECT id FROM libraries WHERE path_norm = ?`, target).Scan(&id)
		if err == nil {
			return ErrLibraryExists
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return err
		}
	}
	return db.changeLibrary(
		`UPDATE libraries SET path = ?, path_norm = ?, last_scanned_at = 0 WHERE path_norm = ?`,
		to, target, utils.CanonPath(from),
	)
}

// FoldersNamed returns the folders with this name, below the top of the library, that
// hold packages. They are relative to the library, with forward slashes.
func (db *DB) FoldersNamed(libraryID int64, name string) ([]string, error) {
	rows, err := db.conn.Query(
		`SELECT rel_path FROM packages WHERE library_id = ? AND INSTR(LOWER(rel_path), ?) > 0`,
		libraryID, "/"+strings.ToLower(name)+"/",
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var folders []string
	for rows.Next() {
		var relPath string
		if err := rows.Scan(&relPath); err != nil {
			return nil, err
		}
		parts := strings.Split(relPath, "/")
		at := slices.IndexFunc(parts[1:], func(part string) bool { return strings.EqualFold(part, name) })
		if folder := strings.Join(parts[:at+2], "/"); at >= 0 && !slices.Contains(folders, folder) {
			folders = append(folders, folder)
		}
	}
	return folders, rows.Err()
}

// MarkLibraryScanned records whether the index of a library is complete.
func (db *DB) MarkLibraryScanned(libraryID int64, scannedAt int64) error {
	return db.changeLibrary(`UPDATE libraries SET last_scanned_at = ? WHERE id = ?`, scannedAt, libraryID)
}

// DeletePackage forgets one file. relPath is canonical, as in PackageRow.
func (db *DB) DeletePackage(libraryID int64, relPath string) error {
	_, err := db.conn.Exec(`DELETE FROM packages WHERE library_id = ? AND rel_path = ?`, libraryID, relPath)
	return err
}

// SetPackageEnabled records that a file was enabled or disabled.
func (db *DB) SetPackageEnabled(libraryID int64, relPath string, enabled bool) error {
	_, err := db.conn.Exec(
		`UPDATE packages SET is_enabled = ? WHERE library_id = ? AND rel_path = ?`, enabled, libraryID, relPath,
	)
	return err
}

// ForgetPackagesOf empties the index of a library. Ratings and favourites stay.
func (db *DB) ForgetPackagesOf(libraryID int64) error {
	_, err := db.conn.Exec(`DELETE FROM packages WHERE library_id = ?`, libraryID)
	return err
}

// FamiliesInLibraries returns the lower-cased families present in the given libraries.
func (db *DB) FamiliesInLibraries(libraryIDs []int64) (map[string]bool, error) {
	families := make(map[string]bool)
	for _, id := range libraryIDs {
		rows, err := db.conn.Query(`SELECT DISTINCT LOWER(family) FROM packages WHERE library_id = ? AND family <> ''`, id)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var family string
			if err := rows.Scan(&family); err != nil {
				rows.Close()
				return nil, err
			}
			families[family] = true
		}
		err = errors.Join(rows.Err(), rows.Close())
		if err != nil {
			return nil, fmt.Errorf("read families: %w", err)
		}
	}
	return families, nil
}
