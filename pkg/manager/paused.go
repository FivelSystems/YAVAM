package manager

import (
	"errors"
	"log"
	"path/filepath"

	"yavam/pkg/gamefolder"
)

// ErrAddingPaused refuses new packages for a library that the game does not load.
var ErrAddingPaused = errors.New("adding packages to this library is paused, because VaM would not load them from there")

// PauseOf says why nothing can be added to the library that holds path. Libraries on
// such a folder cannot be made any more, but may be there from before. The answer is
// not refused for every other library.
func (m *Manager) PauseOf(path string) gamefolder.Check {
	library, found := m.LibraryAt(path)
	if !found {
		return gamefolder.Check{Kind: gamefolder.Fine}
	}
	check := gamefolder.Look(library.Path)
	if check.IsRefused && check.Kind != gamefolder.WindowsDrive {
		return check
	}
	return gamefolder.Around(m.packageFoldersBelow(library.Path))
}

// packageFoldersBelow returns the AddonPackages folders inside a library, as far as
// the index knows packages in them. No folder is searched for this.
func (m *Manager) packageFoldersBelow(libraryPath string) []string {
	if m.db == nil {
		return nil
	}
	id, found, err := m.db.LibraryID(libraryPath)
	if err != nil || !found {
		return nil
	}
	relative, err := m.db.FoldersNamed(id, gamefolder.PackagesFolder)
	if err != nil {
		log.Printf("[Manager] Could not look for a game inside a library: %v", err)
		return nil
	}
	folders := make([]string, len(relative))
	for i, folder := range relative {
		folders[i] = filepath.Join(libraryPath, filepath.FromSlash(folder))
	}
	return folders
}

// requireAdding returns ErrAddingPaused for a library on a folder of the game.
func (m *Manager) requireAdding(path string) error {
	if m.PauseOf(path).IsRefused {
		return ErrAddingPaused
	}
	return nil
}
