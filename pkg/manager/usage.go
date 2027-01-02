package manager

import (
	"path/filepath"
	"slices"
	"strings"

	"yavam/pkg/services/ownfiles"
	"yavam/pkg/utils"
)

// UsageGap is why nobody can say that a package is unused.
type UsageGap string

const (
	NoGap UsageGap = ""
	// UnreadLibraries were never read completely, so something in them may need it.
	UnreadLibraries UsageGap = "libraries"
	// UnreadOwnFiles are still being read.
	UnreadOwnFiles UsageGap = "reading"
	// PartlyReadOwnFiles could not all be read.
	PartlyReadOwnFiles UsageGap = "partial"
)

// Usage is what decides whether packages are unused, besides their dependents.
type Usage struct {
	Gap UsageGap `json:"gap"`
	// UnreadIn are the libraries behind the gap that the viewer can look into.
	UnreadIn []string `json:"unreadIn"`
	// IsOwnChecked is false if no own files are read at all.
	IsOwnChecked bool `json:"isOwnChecked"`
	// OwnFamilies are the packages that own files use, as "creator.package" in lower
	// case. Like dependencies between packages, they count for every version.
	OwnFamilies []string `json:"ownFamilies"`
}

// UsageFor returns only packages that the viewer can look at.
func (m *Manager) UsageFor(viewer Viewer) (Usage, error) {
	usage := Usage{UnreadIn: []string{}, OwnFamilies: []string{}}
	var own ownfiles.Snapshot
	if m.ownFiles != nil {
		own = m.ownFiles.Snapshot(m.GetLibraries())
	}
	usage.IsOwnChecked = own.State != "" && own.State != ownfiles.Off
	switch own.State {
	case ownfiles.Reading:
		usage.Gap = UnreadOwnFiles
	case ownfiles.Partial:
		usage.Gap = PartlyReadOwnFiles
	}
	for _, library := range m.Libraries() {
		if library.LastScannedAt != 0 {
			continue
		}
		usage.Gap = UnreadLibraries
		if viewer.canLookInto(library.Path) {
			usage.UnreadIn = append(usage.UnreadIn, library.Path)
		}
	}

	families := make(map[string]bool)
	for _, file := range own.Files {
		for _, use := range file.Uses {
			if at := strings.LastIndex(use, "."); at > 0 {
				families[use[:at]] = true
			}
		}
	}
	if m.db == nil || len(families) == 0 {
		return usage, nil
	}
	wanted := make([]string, 0, len(families))
	for family := range families {
		wanted = append(wanted, family)
	}
	found, err := m.db.FindPackagesByFamilies(wanted)
	if err != nil {
		return Usage{}, err
	}
	for _, location := range found {
		path := filepath.Join(location.LibraryPath, filepath.FromSlash(location.RelPath))
		if families[location.Family] && viewer.canLookAt(location.LibraryPath, path) {
			usage.OwnFamilies = append(usage.OwnFamilies, location.Family)
			delete(families, location.Family)
		}
	}
	slices.Sort(usage.OwnFamilies)
	return usage, nil
}

func (v Viewer) canLookInto(libraryPath string) bool {
	for _, library := range v.Libraries {
		if utils.CanonPath(library.Path) == utils.CanonPath(libraryPath) {
			return true
		}
	}
	return false
}

// canLookAt is false for files in a closed library inside an open one.
func (v Viewer) canLookAt(libraryPath, path string) bool {
	if !v.canLookInto(libraryPath) {
		return false
	}
	if v.ClosedFoldersIn == nil {
		return true
	}
	return !slices.ContainsFunc(v.ClosedFoldersIn(libraryPath), func(closed string) bool { return utils.IsInsideFolder(path, closed) })
}
