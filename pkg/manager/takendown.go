package manager

import (
	"path/filepath"

	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/takendown"
	"yavam/pkg/utils"
)

// TakenDown is what is known about packages that nobody can download any more.
type TakenDown struct {
	Gap takendown.Gap `json:"gap"`
	// Packages are keyed by file name without its suffix, in lower case.
	Packages map[string]models.TakenDown `json:"packages"`
}

// TakenDownFor returns only packages that the viewer can look at. It may start a check
// in the background; see OnTakenDownChanged.
func (m *Manager) TakenDownFor(viewer Viewer) (TakenDown, error) {
	result := TakenDown{Packages: make(map[string]models.TakenDown)}
	answer, err := m.askTakenDown(func(libraryPath, path, key string, fact models.TakenDown) {
		if _, isNoted := result.Packages[key]; !isNoted && viewer.canLookAt(libraryPath, path) {
			result.Packages[key] = fact
		}
	})
	result.Gap = answer.Gap
	return result, err
}

// askTakenDown asks about the packages of every library, whoever wants to know, and
// calls found for each file that was taken down.
func (m *Manager) askTakenDown(found func(libraryPath, path, key string, fact models.TakenDown)) (takendown.Answer, error) {
	if !m.IsOnline() || m.takenDown == nil {
		return takendown.Answer{Gap: takendown.Off}, nil
	}
	files, err := m.db.ReadablePackageFiles()
	if err != nil {
		return takendown.Answer{Gap: takendown.Unreachable}, err
	}
	ids := make([]string, 0, len(files))
	for _, file := range files {
		ids = append(ids, actions.OfferID(file.FileName))
	}
	answer := m.takenDown.Ask(ids)
	if found == nil || len(answer.TakenDown) == 0 {
		return answer, nil
	}
	for _, file := range files {
		key, _ := utils.PackageIdentity(file.FileName)
		if fact, isGone := answer.TakenDown[key]; isGone {
			found(file.LibraryPath, filepath.Join(file.LibraryPath, filepath.FromSlash(file.RelPath)), key, fact)
		}
	}
	return answer, nil
}

// onlineKnowledge lets a plan ask about the packages it deletes.
type onlineKnowledge struct{ takendown.Answer }

func (k onlineKnowledge) FindTakenDown(key string) (*models.TakenDown, bool) {
	if fact, isGone := k.TakenDown[key]; isGone {
		return &fact, true
	}
	return nil, k.Knows(key)
}

func (m *Manager) addOnlineKnowledge(catalog *actions.Catalog) error {
	answer, err := m.askTakenDown(nil)
	if err != nil {
		return err
	}
	catalog.AddOnlineKnowledge(onlineKnowledge{answer})
	return nil
}

func (m *Manager) takenDownChanged() {
	if m.OnTakenDownChanged != nil {
		m.OnTakenDownChanged()
	}
}
