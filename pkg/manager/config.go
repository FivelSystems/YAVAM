package manager

import (
	"errors"
	"fmt"
	"log"
	"path/filepath"

	"yavam/pkg/database"
	"yavam/pkg/gamefolder"
)

// Library CRUD — all operations delegate to the SQLite DB.
// The config.json libraries array was zeroed out during the migration in
// NewManager and is no longer written to or read from for library management.

// GetLibraries returns the list of configured library paths, ordered by sort_order.
// Falls back gracefully if the DB is unavailable.
func (m *Manager) GetLibraries() []string {
	if m.db == nil {
		return []string{}
	}
	paths, err := m.db.GetLibraryPaths()
	if err != nil {
		log.Printf("[Manager] GetLibraries DB error: %v", err)
		return []string{}
	}
	if paths == nil {
		return []string{}
	}
	return paths
}

// SetLibraries reorders the configured libraries to match paths. It neither adds
// nor removes libraries and leaves their per-library settings untouched.
func (m *Manager) SetLibraries(paths []string) error {
	if m.db == nil {
		return fmt.Errorf("database not available")
	}
	return m.db.SetLibraryOrder(paths)
}

// AddLibrary adds a library path with default permissions if it does not already exist.
// It refuses folders of the game that hold something else than packages.
func (m *Manager) AddLibrary(path string) error {
	if m.db == nil {
		return fmt.Errorf("database not available")
	}
	if m.IsConfiguredLibrary(path) {
		return nil
	}
	if err := gamefolder.Refusal(path); err != nil {
		return err
	}
	if err := m.db.UpsertLibrary(path); err != nil {
		return err
	}
	return m.db.ForgetOwnFileChoice(path) // a folder is a library or own files, never both
}

// AddFolder adds a readable folder as a new library under a name of its own.
func (m *Manager) AddFolder(path, label string) error {
	if err := requireFolder(path); err != nil {
		return err
	}
	path = filepath.Clean(path)
	if m.IsConfiguredLibrary(path) {
		return database.ErrLibraryExists
	}
	if err := m.AddLibrary(path); err != nil {
		return err
	}
	added, _ := m.LibraryAt(path)
	added.Label = label
	if err := m.UpdateLibrary(added); err != nil {
		return errors.Join(err, m.RemoveLibrary(path))
	}
	return nil
}

// RemoveLibrary removes a library and all its associated package records, and
// stops any scan still running on it.
func (m *Manager) RemoveLibrary(path string) error {
	if m.db == nil {
		return fmt.Errorf("database not available")
	}
	if m.Jobs.Uses(path) {
		return ErrLibraryBusy
	}
	if err := m.db.DeleteLibrary(path); err != nil {
		return err
	}
	m.scans.cancelScansOf(path)
	return nil
}
