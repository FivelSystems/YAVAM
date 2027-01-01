package actions

import (
	"slices"
	"strconv"
	"strings"

	"yavam/pkg/utils"
)

// OfferID returns what a package is called online: its file name without suffix.
func OfferID(fileName string) string {
	return strings.TrimSuffix(fileName, utils.EnabledPackageSuffix)
}

// NewOffer describes a package that can be downloaded, from its file name.
func NewOffer(fileName string, resourceID int, imageURL string, canDownload bool) Package {
	id := OfferID(fileName)
	creator, name, version := splitID(id)
	return Package{
		FileName: fileName, Creator: creator, Name: name, Version: version, IsEnabled: true,
		Online: &Offer{ID: id, ResourceID: resourceID, ImageURL: imageURL, CanDownload: canDownload},
	}
}

func splitID(id string) (creator, name, version string) {
	creator, rest, _ := strings.Cut(id, ".")
	dot := strings.LastIndex(rest, ".")
	if dot < 0 {
		return creator, rest, ""
	}
	return creator, rest[:dot], rest[dot+1:]
}

// offered finds a package picked online. What this computer already has is never
// downloaded again, so a file that may be copied stands in for it.
func (c *Catalog) offered(id string) *Package {
	key := strings.ToLower(id)
	for _, library := range c.libraries {
		if !library.CanDownload {
			continue
		}
		if held := newest(library.byKey[key], isReadable); held != nil {
			return held
		}
	}
	family, _ := splitDependency(id)
	for _, offer := range c.offers[family] {
		if offer.key == key {
			return offer
		}
	}
	return nil
}

// Standing is what the libraries have to do with an online package.
type Standing struct {
	// InstalledIn are the libraries with the newest version there is here.
	InstalledIn      []string `json:"installedIn"`
	InstalledPath    string   `json:"installedPath"`
	InstalledVersion string   `json:"installedVersion"`
	HasUpdate        bool     `json:"hasUpdate"`
	// NeededBy counts packages of the open library that lack it.
	NeededBy int `json:"neededBy"`
}

// StandingOf compares an online package with every library. The open library
// comes first wherever there is a choice.
func (c *Catalog) StandingOf(id, openLibrary string) Standing {
	family, versionText := splitDependency(id)
	version, _ := strconv.Atoi(versionText)
	standing := Standing{InstalledIn: []string{}}
	var best *Package
	for _, library := range c.openFirst(openLibrary) {
		held := newest(library.byFamily[family], isReadable)
		switch {
		case held == nil:
			continue
		case best == nil || held.version > best.version:
			best, standing.InstalledIn = held, []string{library.Path}
		case held.version == best.version:
			standing.InstalledIn = append(standing.InstalledIn, library.Path)
		}
	}
	if best != nil {
		standing.InstalledPath, standing.InstalledVersion = best.Path, best.Version
		standing.HasUpdate = version > best.version
		return standing
	}
	standing.NeededBy = len(c.waitingFor(family, openLibrary))
	return standing
}

func (c *Catalog) openFirst(openLibrary string) []*library {
	ordered := make([]*library, 0, len(c.libraries))
	for _, library := range c.libraries {
		if utils.CanonPath(library.Path) == utils.CanonPath(openLibrary) {
			ordered = slices.Insert(ordered, 0, library)
		} else {
			ordered = append(ordered, library)
		}
	}
	return ordered
}

// waitingFor returns packages of a library that depend on a family. Like
// everywhere else, disabled ones are not missing anything.
func (c *Catalog) waitingFor(family, libraryPath string) []*Package {
	library := c.library(libraryPath)
	if library == nil {
		return nil
	}
	var waiting []*Package
	for _, user := range library.users[family] {
		if user.IsEnabled && isReadable(user) && (len(waiting) == 0 || waiting[len(waiting)-1] != user) {
			waiting = append(waiting, user)
		}
	}
	return waiting
}

// UsersMissing names the packages of a library that lack an online package.
func (c *Catalog) UsersMissing(id, libraryPath string) []*User {
	family, _ := splitDependency(id)
	users := []*User{}
	if c.isHeld(family) {
		return users
	}
	for _, user := range c.waitingFor(family, libraryPath) {
		if len(users) == maxUsersNamed {
			break
		}
		users = append(users, &User{Path: user.Path, Creator: user.Creator, Name: user.Name, Version: user.Version})
	}
	return users
}

func (c *Catalog) isHeld(family string) bool {
	return slices.ContainsFunc(c.libraries, func(library *library) bool { return len(library.byFamily[family]) > 0 })
}

// Need is something packages of a library depend on that no library has.
type Need struct {
	// Declared are the ids as the packages wrote them, such as "Creator.Name.latest".
	Declared []string
	Users    int
}

// MissingFrom returns what the packages of a library depend on and no library has.
func (c *Catalog) MissingFrom(libraryPath string) []Need {
	library := c.library(libraryPath)
	if library == nil {
		return nil
	}
	var needs []Need
	for family := range library.users {
		if c.isHeld(family) {
			continue
		}
		waiting := c.waitingFor(family, libraryPath)
		need := Need{Users: len(waiting)}
		for _, user := range waiting {
			for _, declared := range user.dependencies {
				isSame := func(known string) bool { return strings.EqualFold(known, declared) }
				if own, _ := splitDependency(declared); own == family && !utils.IsBuiltinDependency(declared) && !slices.ContainsFunc(need.Declared, isSame) {
					need.Declared = append(need.Declared, declared)
				}
			}
		}
		if len(need.Declared) > 0 {
			needs = append(needs, need)
		}
	}
	return needs
}

// NewestIn returns the newest readable version this computer has of everything a
// library holds.
func (c *Catalog) NewestIn(libraryPath string) []*Package {
	library := c.library(libraryPath)
	if library == nil {
		return nil
	}
	var found []*Package
	for family := range library.byFamily {
		var best *Package
		for _, other := range c.libraries {
			if held := newest(other.byFamily[family], isReadable); held != nil && (best == nil || held.version > best.version) {
				best = held
			}
		}
		if best != nil {
			found = append(found, best)
		}
	}
	return found
}

// Family is "creator.name", lower-cased, which all versions share.
func (p *Package) Family() string { return p.family }

// VersionNumber is 0 for versions that are not numbers.
func (p *Package) VersionNumber() int { return p.version }

// Holder returns the file that serves a dependency, looking in the library at
// near first. isFit is false for a version other than the one asked for.
func (c *Catalog) Holder(declared, near string) (held *Package, isFit bool) {
	family, wanted := splitDependency(declared)
	ordered := c.openFirst(near)
	for _, library := range ordered {
		if held := newest(library.byFamily[family], func(p *Package) bool { return isReadable(p) && p.satisfies(wanted) }); held != nil {
			return held, true
		}
	}
	for _, library := range ordered {
		if held := newest(library.byFamily[family], isReadable); held != nil {
			return held, false
		}
	}
	return nil, false
}

// LackedBy returns what a package depends on that its own library does not have
// in any version, and the library.
func (c *Catalog) LackedBy(path string) (declared []string, libraryPath string) {
	pkg := c.at(path)
	if pkg == nil {
		return nil, ""
	}
	library := c.library(pkg.Library)
	for _, id := range pkg.dependencies {
		if family, _ := splitDependency(id); family != pkg.family && !utils.IsBuiltinDependency(id) && library.dependencyIn(id) == nil {
			declared = append(declared, id)
		}
	}
	slices.Sort(declared)
	return declared, library.Path
}

// IDsAt names the packages at these paths the way offers are named.
func (c *Catalog) IDsAt(paths []string) []string {
	ids := make([]string, 0, len(paths))
	for _, path := range paths {
		if pkg := c.at(path); pkg != nil {
			ids = append(ids, OfferID(pkg.FileName))
		}
	}
	return ids
}
