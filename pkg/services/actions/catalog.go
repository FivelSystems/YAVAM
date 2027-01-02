// Package actions works out what a bulk action would do to every copy of the
// chosen packages, and why it would leave some alone, before anything runs.
package actions

import (
	"strconv"
	"strings"

	"yavam/pkg/models"
	"yavam/pkg/utils"
)

// Package is one package file, or one that can be downloaded.
type Package struct {
	Path        string `json:"filePath"`
	Library     string `json:"library"`
	FileName    string `json:"fileName"` // without the suffix of disabled files
	Creator     string `json:"creator"`
	Name        string `json:"packageName"`
	Version     string `json:"version"`
	Type        string `json:"type"`
	LicenseType string `json:"licenseType"`
	Size        int64  `json:"size"`
	IsEnabled   bool   `json:"isEnabled"`
	IsCorrupt   bool   `json:"isCorrupt"`

	// Online is set for packages that are not on this computer yet.
	Online *Offer `json:"online,omitempty"`

	key          string // equal for every copy of the file, enabled or not
	family       string // "creator.name", lower-cased
	version      int
	dependencies []string
	fileDate     string // RFC 3339
}

// Offer is where a package can be downloaded.
type Offer struct {
	// ID is the file name without its suffix, such as "Creator.Name.3".
	ID         string `json:"id"`
	ResourceID int    `json:"resourceId"`
	ImageURL   string `json:"imageUrl"`
	// CanDownload is false for packages that only their creator hands out.
	CanDownload bool `json:"canDownload"`
}

// Library is a library together with what the person asking may do in it.
type Library struct {
	models.Library
	Packages []models.VarPackage
	// Files that belong to a library inside this one are listed here too, because
	// this one depends on them, but they are acted upon only over there.
	OwnerOf func(path string) string
}

type library struct {
	models.Library
	isPaused bool
	packages []*Package
	own      []*Package
	byKey    map[string][]*Package
	byFamily map[string][]*Package
	users    map[string][]*Package // by the family they depend on
}

// Catalog holds every package the person asking can see.
type Catalog struct {
	libraries []*library
	byPath    map[string]*Package
	// offers are packages that can be downloaded, by family.
	offers map[string][]*Package
	own    own
	online OnlineKnowledge
}

// NewCatalog indexes the libraries. Offers may be empty.
func NewCatalog(sources []Library, offers []Package) *Catalog {
	catalog := &Catalog{byPath: make(map[string]*Package), offers: make(map[string][]*Package, len(offers))}
	for _, source := range sources {
		indexed := &library{
			Library: source.Library,
			byKey:   make(map[string][]*Package), byFamily: make(map[string][]*Package), users: make(map[string][]*Package),
		}
		for _, file := range source.Packages {
			pkg := fromFile(file, source.Path)
			indexed.add(pkg)
			if source.OwnerOf == nil || utils.CanonPath(source.OwnerOf(file.FilePath)) == utils.CanonPath(source.Path) {
				indexed.own = append(indexed.own, pkg)
				catalog.byPath[utils.CanonPath(pkg.Path)] = pkg
			}
		}
		catalog.libraries = append(catalog.libraries, indexed)
	}
	catalog.AddOffers(offers)
	return catalog
}

// AddOffers makes packages known that can be downloaded.
func (c *Catalog) AddOffers(offers []Package) {
	for i := range offers {
		offer := &offers[i]
		offer.complete(nil)
		c.offers[offer.family] = append(c.offers[offer.family], offer)
	}
}

func (l *library) add(pkg *Package) {
	l.packages = append(l.packages, pkg)
	l.byKey[pkg.key] = append(l.byKey[pkg.key], pkg)
	l.byFamily[pkg.family] = append(l.byFamily[pkg.family], pkg)
	for _, declared := range pkg.dependencies {
		family, _ := splitDependency(declared)
		if family != pkg.family {
			l.users[family] = append(l.users[family], pkg)
		}
	}
}

func fromFile(file models.VarPackage, libraryPath string) *Package {
	pkg := &Package{
		Path: file.FilePath, Library: libraryPath, FileName: enabledName(file.FileName),
		Creator: file.Meta.Creator, Name: file.Meta.PackageName, Version: file.Meta.Version,
		Type: file.Type, LicenseType: file.LicenseType, Size: file.Size,
		IsEnabled: file.IsEnabled, IsCorrupt: file.IsCorrupt, fileDate: file.CreationDate,
	}
	declared := make([]string, 0, len(file.Meta.Dependencies))
	for id := range file.Meta.Dependencies {
		declared = append(declared, id)
	}
	pkg.complete(declared)
	return pkg
}

func (p *Package) complete(dependencies []string) {
	p.key, _ = utils.PackageIdentity(p.FileName)
	p.family = strings.ToLower(p.Creator + "." + p.Name)
	p.version, _ = strconv.Atoi(p.Version)
	if dependencies != nil {
		p.dependencies = dependencies
	}
}

// WithDependencies returns the offer with the ids it declares.
func (p Package) WithDependencies(ids []string) Package {
	p.dependencies = ids
	return p
}

func enabledName(fileName string) string {
	if strings.HasSuffix(strings.ToLower(fileName), utils.DisabledPackageSuffix) {
		return utils.ToggledPackagePath(fileName)
	}
	return fileName
}

// splitDependency separates "Creator.Name.3" into its family and the version it
// asks for, which is a number, "latest" or "min3".
func splitDependency(declared string) (family, wanted string) {
	declared = strings.ToLower(strings.TrimSpace(declared))
	dot := strings.LastIndex(declared, ".")
	if dot <= 0 {
		return declared, ""
	}
	return declared[:dot], declared[dot+1:]
}

// satisfies reports whether p is the version a dependency asks for.
func (p *Package) satisfies(wanted string) bool {
	if least, isMinimum := strings.CutPrefix(wanted, "min"); isMinimum {
		if version, err := strconv.Atoi(least); err == nil {
			return p.version >= version
		}
	}
	if version, err := strconv.Atoi(wanted); err == nil {
		return p.version == version
	}
	return true
}

// at finds a file, also if it was enabled or disabled since its path was noted.
func (c *Catalog) at(path string) *Package {
	if pkg := c.byPath[utils.CanonPath(path)]; pkg != nil {
		return pkg
	}
	return c.byPath[utils.CanonPath(utils.ToggledPackagePath(path))]
}

func (c *Catalog) library(path string) *library {
	for _, candidate := range c.libraries {
		if utils.CanonPath(candidate.Path) == utils.CanonPath(path) {
			return candidate
		}
	}
	return nil
}

// newest returns the newest of the packages that pass, preferring enabled files.
func newest(packages []*Package, passes func(*Package) bool) *Package {
	var best *Package
	for _, pkg := range packages {
		if !passes(pkg) {
			continue
		}
		if best == nil || pkg.version > best.version || (pkg.version == best.version && pkg.IsEnabled && !best.IsEnabled) {
			best = pkg
		}
	}
	return best
}

func isReadable(pkg *Package) bool { return !pkg.IsCorrupt }

// dependencyIn finds what satisfies a declared dependency inside one library. A
// version that does not fit is better than none: VaM tries it as well.
func (l *library) dependencyIn(declared string) *Package {
	family, wanted := splitDependency(declared)
	copies := l.byFamily[family]
	if fitting := newest(copies, func(p *Package) bool { return isReadable(p) && p.satisfies(wanted) }); fitting != nil {
		return fitting
	}
	return newest(copies, isReadable)
}

func (l *library) dependenciesOf(pkg *Package) []*Package {
	var found []*Package
	for _, declared := range pkg.dependencies {
		if dependency := l.dependencyIn(declared); dependency != nil && dependency.family != pkg.family {
			found = append(found, dependency)
		}
	}
	return found
}
