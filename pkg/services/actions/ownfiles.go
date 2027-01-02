package actions

import (
	"path/filepath"
	"slices"
	"strings"

	"yavam/pkg/services/ownfiles"
	"yavam/pkg/utils"
)

// OwnFile is a scene, look or preset of the user.
type OwnFile struct {
	Name   string `json:"name"`
	Kind   string `json:"kind"`
	Folder string `json:"folder"`
	// Game is the name of the game's folder.
	Game string `json:"game"`

	path string // of the game, and of the file in it
}

// OwnUse says that own files need a copy. Names and the count are left out for
// devices that may not know them.
type OwnUse struct {
	Files []*OwnFile `json:"files"`
	Count int        `json:"count"`
}

// OwnLoss is what the user's own files lose in a plan.
type OwnLoss struct {
	// Here are files whose game loads the very copy that goes. Away are files whose
	// game has no copy of its own, so that this was the last one they could use.
	Here *OwnUse `json:"here"`
	Away *OwnUse `json:"away"`
	// Spare are libraries that still have a copy of something the files lose.
	Spare []string `json:"spare"`
}

type ownRequest struct {
	file   *OwnFile
	game   string
	wanted string
}

// own is what the catalog knows about the user's files.
type own struct {
	state     ownfiles.State
	isNamed   bool
	requests  map[string][]ownRequest // by the family they ask for
	realPaths map[string]string
}

// AddOwnFiles makes the user's own files known. isNamed is for people who may see
// their names.
func (c *Catalog) AddOwnFiles(snapshot ownfiles.Snapshot, isNamed bool) {
	c.own = own{state: snapshot.State, isNamed: isNamed, requests: make(map[string][]ownRequest), realPaths: snapshot.RealPaths}
	for _, file := range snapshot.Files {
		name, kind, folder := ownfiles.Describe(file.RelPath)
		described := &OwnFile{Name: name, Kind: kind, Folder: folder, Game: filepath.Base(file.Game), path: filepath.Join(file.Game, file.RelPath)}
		for _, declared := range file.Uses {
			family, wanted := splitDependency(declared)
			c.own.requests[family] = append(c.own.requests[family], ownRequest{file: described, game: file.Game, wanted: wanted})
		}
	}
}

// IsOwnUseUnknown reports whether an own file might need something without YAVAM
// knowing it.
func (c *Catalog) IsOwnUseUnknown() bool {
	return c.own.state == ownfiles.Reading || c.own.state == ownfiles.Partial
}

// loss is what own files lose when one copy goes.
type loss struct {
	here, away []*OwnFile
	spare      []string
}

func (l loss) files() []*OwnFile {
	return union(slices.Clone(l.here), l.away)
}

// lossOf finds the own files that would miss pkg. Each needs one copy that it can
// use: its game loads only what is in AddonPackages, and a copy in an archive still
// helps if the game has none. Files in going do not count as copies.
func (c *Catalog) lossOf(pkg *Package, going map[*Package]bool, isDisabling bool) loss {
	var lost loss
	requests := c.own.requests[pkg.family]
	if len(requests) == 0 || pkg.IsCorrupt {
		return lost
	}
	others := c.otherCopies(pkg, going)
	for _, request := range requests {
		if !pkg.satisfies(request.wanted) {
			continue
		}
		isHere := ownfiles.IsLoadedBy(pkg.Path, request.game)
		// A disabled copy can be enabled again, so elsewhere nothing is lost.
		if isDisabling && !isHere {
			continue
		}
		isSaved, spare := false, []string{}
		for _, other := range others {
			switch {
			case !other.satisfies(request.wanted):
			case !ownfiles.IsLoadedBy(other.Path, request.game):
				spare = append(spare, other.Library)
			case !isHere || (other.version >= pkg.version && (other.IsEnabled || !isDisabling)):
				isSaved = true
			}
		}
		if isSaved {
			continue
		}
		files := &lost.away
		if isHere {
			files = &lost.here
		}
		if !slices.Contains(*files, request.file) {
			*files = append(*files, request.file)
		}
		lost.spare = union(lost.spare, spare)
	}
	return lost
}

func (c *Catalog) isMissedByOwnFiles(pkg *Package) bool {
	return len(c.lossOf(pkg, nil, false).files()) > 0
}

// otherCopies returns the readable files of the same family that stay. Libraries
// that lead to one folder hold the same file, which is not another copy.
func (c *Catalog) otherCopies(pkg *Package, going map[*Package]bool) []*Package {
	gone := map[string]bool{c.realPath(pkg): true}
	for _, library := range c.libraries {
		for _, other := range library.byFamily[pkg.family] {
			if going[other] {
				gone[c.realPath(other)] = true
			}
		}
	}
	var others []*Package
	for _, library := range c.libraries {
		for _, other := range library.byFamily[pkg.family] {
			if !other.IsCorrupt && !gone[c.realPath(other)] {
				others = append(others, other)
			}
		}
	}
	return others
}

func (c *Catalog) realPath(pkg *Package) string {
	folder, isLinked := c.own.realPaths[utils.CanonPath(pkg.Library)]
	if !isLinked {
		return utils.CanonPath(pkg.Path)
	}
	relative, err := filepath.Rel(pkg.Library, pkg.Path)
	if err != nil {
		return utils.CanonPath(pkg.Path)
	}
	return utils.CanonPath(filepath.Join(folder, relative))
}

// describeOwn returns nil if there is nothing to tell.
func (c *Catalog) describeOwn(files []*OwnFile) *OwnUse {
	if len(files) == 0 {
		return nil
	}
	use := &OwnUse{Files: []*OwnFile{}}
	if c.own.isNamed {
		sorted := slices.SortedFunc(slices.Values(files), func(a, b *OwnFile) int {
			return strings.Compare(strings.ToLower(a.path), strings.ToLower(b.path))
		})
		use.Count, use.Files = len(files), sorted[:min(len(files), maxUsersNamed)]
	}
	return use
}

// OwnFilesAnswer is what own files have to do with one package.
type OwnFilesAnswer struct {
	State ownfiles.State `json:"state"`
	// Use is nil if no own file would miss this copy.
	Use *OwnUse `json:"use"`
}

// OwnFilesUsing finds the own files that would miss the package at path.
func (c *Catalog) OwnFilesUsing(path string) OwnFilesAnswer {
	answer := OwnFilesAnswer{State: c.own.state}
	if pkg := c.at(path); pkg != nil {
		answer.Use = c.describeOwn(c.lossOf(pkg, nil, false).files())
	}
	return answer
}
