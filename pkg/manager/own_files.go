package manager

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"yavam/pkg/database"
	"yavam/pkg/gamefolder"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/ownfiles"
	"yavam/pkg/utils"
)

// maxOwnPicture is far above what the game saves beside a scene.
const maxOwnPicture = 16 << 20

var (
	// ErrNotOwnFiles is returned for folders that do not hold the user's own files.
	ErrNotOwnFiles = errors.New("there are no Custom and Saves folders in it")
	// ErrIsLibrary is returned because a folder is a library or own files, never both.
	ErrIsLibrary = errors.New("this folder is one of your libraries")
	// ErrNoPicture is returned for own files without a picture, and for any other path.
	ErrNoPicture = errors.New("there is no picture")
)

// RefreshOwnFiles looks for changes in the user's own files in the background.
func (m *Manager) RefreshOwnFiles() {
	if m.ownFiles != nil {
		m.ownFiles.Snapshot(m.GetLibraries())
	}
}

func (m *Manager) usageChanged() {
	if m.OnOwnFilesChanged != nil {
		m.OnOwnFilesChanged()
	}
}

// OwnFilesUsing says which own files of the user would miss a package.
func (m *Manager) OwnFilesUsing(viewer Viewer, path string) (actions.OwnFilesAnswer, error) {
	catalog, err := m.catalogFor(viewer)
	if err != nil {
		return actions.OwnFilesAnswer{}, err
	}
	return catalog.OwnFilesUsing(path), nil
}

// OwnFileFolders lists where own files are read, or could be.
func (m *Manager) OwnFileFolders() ([]ownfiles.Folder, error) {
	if m.ownFiles == nil {
		return []ownfiles.Folder{}, nil
	}
	return m.ownFiles.Folders(m.GetLibraries())
}

// RetryOwnFiles reads everything that changed or failed, and returns when it is done.
func (m *Manager) RetryOwnFiles() ([]ownfiles.Folder, error) {
	if m.ownFiles != nil {
		m.ownFiles.ReadNow(m.GetLibraries())
	}
	return m.OwnFileFolders()
}

// ReadOwnFiles turns reading the own files in a folder on or off. The games of
// libraries are on until they are turned off; other folders have to be added.
func (m *Manager) ReadOwnFiles(path string, isRead bool) error {
	if m.db == nil {
		return errors.New("database not available")
	}
	path = filepath.Clean(strings.TrimSpace(path))
	isOfLibrary := slices.ContainsFunc(m.GetLibraries(), func(library string) bool {
		game := ownfiles.GameOf(library)
		return game != "" && utils.CanonPath(game) == utils.CanonPath(path)
	})
	var err error
	switch {
	case isOfLibrary == isRead: // as it is without a decision
		err = m.db.ForgetOwnFileChoice(path)
	case isOfLibrary:
		err = m.db.SetOwnFileChoice(database.OwnFileChoice{Path: path})
	case m.IsConfiguredLibrary(path):
		return ErrIsLibrary
	default:
		if kind := gamefolder.Look(path).Kind; kind != gamefolder.Scenes && kind != gamefolder.Game {
			return ErrNotOwnFiles
		}
		err = m.db.SetOwnFileChoice(database.OwnFileChoice{Path: path, IsRead: true})
	}
	if err != nil {
		return err
	}
	m.RefreshOwnFiles()
	m.usageChanged()
	return nil
}

// OwnFilePicture returns the picture beside an own file that YAVAM has read. It opens
// nothing else, whatever path it is given.
func (m *Manager) OwnFilePicture(path string) ([]byte, error) {
	if m.ownFiles == nil || !m.ownFiles.Knows(m.GetLibraries(), path) {
		return nil, ErrNoPicture
	}
	picture, err := os.Open(strings.TrimSuffix(path, filepath.Ext(path)) + ".jpg")
	if err != nil {
		return nil, ErrNoPicture
	}
	defer picture.Close()
	if info, err := picture.Stat(); err != nil || !info.Mode().IsRegular() || info.Size() > maxOwnPicture {
		return nil, ErrNoPicture
	}
	return io.ReadAll(io.LimitReader(picture, maxOwnPicture))
}
