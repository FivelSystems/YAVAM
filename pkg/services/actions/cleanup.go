package actions

import (
	"cmp"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"yavam/pkg/models"
	"yavam/pkg/utils"
)

// KeepRule is which copy of a duplicate is suggested for keeping.
type KeepRule string

const (
	// KeepInFolder decides only when exactly one copy fits, because where a file is
	// was somebody's choice.
	KeepInFolder KeepRule = "folder"
	KeepNewest   KeepRule = "newest"
	KeepOldest   KeepRule = "oldest"
)

// CleanupQuery asks what could go from a library.
type CleanupQuery struct {
	Library string   `json:"library"`
	Keep    KeepRule `json:"keep"`
	// Folder is the one KeepInFolder prefers, or nil for any. Empty is the top of
	// the library.
	Folder *string `json:"folder"`
}

// FindingReason says why something is, or is not, suggested.
type FindingReason string

const (
	NewerExists     FindingReason = "newer"
	NewerIsDisabled FindingReason = "newer-disabled"
	// AskedFor means that User depends on exactly this version.
	AskedFor FindingReason = "used"
	// AskedForByOwnFiles means that a scene, look or preset of the user needs it.
	AskedForByOwnFiles FindingReason = "own-files"
	// OwnFilesNotRead means that one of them may need it, but not all were read.
	OwnFilesNotRead FindingReason = "own-files-unread"
)

// Finding is a file that could go.
type Finding struct {
	Path string             `json:"filePath"`
	Kind models.CleanupKind `json:"kind"`
	// Set is equal for the copies of one duplicate.
	Set    string `json:"set"`
	Folder string `json:"folder"`
	// IsSuggested findings are safe enough to start ticked.
	IsSuggested bool          `json:"isSuggested"`
	Reason      FindingReason `json:"reason"`
	// NewerVersion is the one that stays instead of an old version.
	NewerVersion string `json:"newerVersion"`
	User         *User  `json:"user"`
}

// MayChange reports whether the person asking may change files in a library.
func (c *Catalog) MayChange(libraryPath string) bool {
	library := c.library(libraryPath)
	return library != nil && library.CanEdit
}

// IsScanned reports whether a library was ever read to the end. Before that,
// packages can look unused although something depends on them.
func (c *Catalog) IsScanned(libraryPath string) bool {
	library := c.library(libraryPath)
	return library != nil && library.LastScannedAt != 0
}

// FindCleanup lists everything that could go from a library. A file is listed
// under one kind only.
func (c *Catalog) FindCleanup(query CleanupQuery) []Finding {
	library := c.library(query.Library)
	if library == nil {
		return []Finding{}
	}
	findings := library.findDuplicates(query)
	isTaken := make(map[string]bool, len(findings))
	for _, finding := range findings {
		isTaken[finding.Path] = true
	}
	for _, pkg := range library.sorted() {
		switch {
		case pkg.IsCorrupt:
			findings = append(findings, Finding{Path: pkg.Path, Kind: models.CleanupCorrupt, Folder: folderOf(pkg), IsSuggested: true})
		case isTaken[pkg.Path]:
		default:
			if newer := library.newerThan(pkg, nil); newer != nil {
				findings = append(findings, c.judgeOld(pkg, newer))
			}
		}
	}
	return findings
}

func (l *library) sorted() []*Package {
	return slices.SortedFunc(slices.Values(l.own), func(a, b *Package) int {
		return cmp.Compare(strings.ToLower(a.Path), strings.ToLower(b.Path))
	})
}

// isComparable is false for files that must be left alone: an unreadable one
// cannot stand in for another, and those without a name have nothing in common.
func (p *Package) isComparable() bool { return !p.IsCorrupt && p.Creator != "" && p.Name != "" }

func (p *Package) copySet() string { return fmt.Sprintf("%s|%s|%d", p.family, p.Version, p.Size) }

func (p *Package) hasVersionNumber() bool {
	_, err := strconv.Atoi(p.Version)
	return err == nil
}

func (l *library) findDuplicates(query CleanupQuery) []Finding {
	sets, order := make(map[string][]*Package), []string{}
	for _, pkg := range l.sorted() {
		if !pkg.isComparable() {
			continue
		}
		set := pkg.copySet()
		if sets[set] == nil {
			order = append(order, set)
		}
		sets[set] = append(sets[set], pkg)
	}
	slices.Sort(order)
	findings := []Finding{}
	for _, set := range order {
		copies := sets[set]
		if len(copies) < 2 {
			continue
		}
		keeper := suggestKeeper(copies, query)
		for _, pkg := range copies {
			findings = append(findings, Finding{
				Path: pkg.Path, Kind: models.CleanupDuplicate, Set: set, Folder: folderOf(pkg), IsSuggested: keeper != nil && pkg != keeper,
			})
		}
	}
	return findings
}

// suggestKeeper returns nil when only a person can decide. An enabled copy is
// never given up for a disabled one, because VaM would lose a package it loads.
func suggestKeeper(copies []*Package, query CleanupQuery) *Package {
	isSameName := func(pkg *Package) bool { return pkg.key == copies[0].key }
	// VaM finds packages by file name, so other names are not interchangeable.
	if !utils.Every(copies, isSameName) {
		return nil
	}
	isAnyEnabled := slices.ContainsFunc(copies, func(pkg *Package) bool { return pkg.IsEnabled })
	if query.Keep == KeepNewest || query.Keep == KeepOldest {
		return slices.MinFunc(copies, func(a, b *Package) int {
			if a.IsEnabled != b.IsEnabled {
				return preferTrue(a.IsEnabled)
			}
			byAge := a.fileTime().Compare(b.fileTime())
			if query.Keep == KeepNewest {
				return -byAge
			}
			return byAge
		})
	}
	var fitting []*Package
	for _, pkg := range copies {
		folder := folderOf(pkg)
		if (query.Folder == nil && folder != "") || (query.Folder != nil && strings.EqualFold(folder, *query.Folder)) {
			fitting = append(fitting, pkg)
		}
	}
	if len(fitting) != 1 || (isAnyEnabled && !fitting[0].IsEnabled) {
		return nil
	}
	return fitting[0]
}

func preferTrue(isFirst bool) int {
	if isFirst {
		return -1
	}
	return 1
}

// fileTime is zero for files without a readable date.
func (p *Package) fileTime() time.Time {
	date, _ := time.Parse(time.RFC3339, p.fileDate)
	return date
}

// newerThan returns what can stay instead of pkg, preferring enabled files and
// then the highest version. Files in going do not count.
func (l *library) newerThan(pkg *Package, going map[*Package]bool) *Package {
	if !pkg.isComparable() || !pkg.hasVersionNumber() {
		return nil
	}
	var best *Package
	for _, other := range l.byFamily[pkg.family] {
		if going[other] || !other.isComparable() || !other.hasVersionNumber() || other.version <= pkg.version {
			continue
		}
		if best == nil || (other.IsEnabled && !best.IsEnabled) || (other.IsEnabled == best.IsEnabled && other.version > best.version) {
			best = other
		}
	}
	return best
}

func (c *Catalog) judgeOld(pkg, newer *Package) Finding {
	finding := Finding{Path: pkg.Path, Kind: models.CleanupObsolete, Folder: folderOf(pkg), NewerVersion: newer.Version}
	if user := c.userOfExactly(pkg); user != nil {
		finding.Reason, finding.User = AskedFor, userOf(user)
		return finding
	}
	if pkg.IsEnabled && !newer.IsEnabled {
		finding.Reason = NewerIsDisabled
		return finding
	}
	if c.isMissedByOwnFiles(pkg) {
		finding.Reason = AskedForByOwnFiles
		return finding
	}
	if c.IsOwnUseUnknown() {
		finding.Reason = OwnFilesNotRead
		return finding
	}
	finding.Reason, finding.IsSuggested = NewerExists, true
	return finding
}

func userOf(pkg *Package) *User {
	return &User{Path: pkg.Path, Creator: pkg.Creator, Name: pkg.Name, Version: pkg.Version}
}

// userOfExactly finds a package that names this very version, in any library that
// has no other copy of it.
func (c *Catalog) userOfExactly(pkg *Package) *Package {
	for _, library := range c.openFirst(pkg.Library) {
		isOwn := utils.CanonPath(library.Path) == utils.CanonPath(pkg.Library)
		if !isOwn && library.holdsBesides(pkg, library.byKey[pkg.key]) {
			continue
		}
		for _, user := range library.users[pkg.family] {
			if isReadable(user) && user.asksForExactly(pkg) {
				return user
			}
		}
	}
	return nil
}

// holdsBesides reports whether one of the candidates is readable and another file
// than pkg. A library inside another one lists the same file twice.
func (l *library) holdsBesides(pkg *Package, candidates []*Package) bool {
	return slices.ContainsFunc(candidates, func(other *Package) bool {
		return isReadable(other) && utils.CanonPath(other.Path) != utils.CanonPath(pkg.Path)
	})
}

// usersOf returns the packages of any library that would miss pkg. Disabled ones
// count as well, because they can be turned on again.
func (c *Catalog) usersOf(pkg *Package) []*Package {
	users, seen := []*Package{}, make(map[string]bool)
	for _, library := range c.libraries {
		isOwn := utils.CanonPath(library.Path) == utils.CanonPath(pkg.Library)
		if !isOwn && library.holdsBesides(pkg, library.byFamily[pkg.family]) {
			continue
		}
		for _, user := range library.users[pkg.family] {
			// A library inside another one lists the same file twice.
			if path := utils.CanonPath(user.Path); isReadable(user) && !seen[path] {
				seen[path] = true
				users = append(users, user)
			}
		}
	}
	return users
}

// usersElsewhere are the users outside the library of pkg that stay.
func (p *planner) usersElsewhere(pkg *Package, affected map[*Package]bool) []*Package {
	return slices.DeleteFunc(p.usersOf(pkg), func(user *Package) bool {
		return affected[p.at(user.Path)] || utils.CanonPath(user.Library) == utils.CanonPath(pkg.Library)
	})
}

// Obtainable is a package that may be had again, with how many others depend on it.
type Obtainable struct {
	*Package
	UserCount int
	// IsUsedByOwnFiles is true if a scene, look or preset of the user would miss it.
	IsUsedByOwnFiles bool
}

// Obtainable returns the healthy packages of a library that may be had again for
// free, as far as their own license says. Only those that pass isOffered are looked
// at. What Cleanup lists for another reason is not repeated.
func (c *Catalog) Obtainable(libraryPath string, isOffered func(id string) bool) []Obtainable {
	library := c.library(libraryPath)
	if library == nil {
		return nil
	}
	var obtainable []Obtainable
	isListed := make(map[string]bool)
	for _, finding := range c.FindCleanup(CleanupQuery{Library: libraryPath}) {
		isListed[finding.Path] = true
	}
	for _, pkg := range library.sorted() {
		if isListed[pkg.Path] || !pkg.isComparable() || IsPaid(pkg.LicenseType) || !isOffered(OfferID(pkg.FileName)) {
			continue
		}
		obtainable = append(obtainable, Obtainable{Package: pkg, UserCount: len(c.usersOf(pkg)), IsUsedByOwnFiles: c.isMissedByOwnFiles(pkg)})
	}
	return obtainable
}

// CorruptIn returns the unreadable files of a library.
func (c *Catalog) CorruptIn(libraryPath string) []*Package {
	library := c.library(libraryPath)
	if library == nil {
		return nil
	}
	return slices.DeleteFunc(library.sorted(), isReadable)
}

// IsSameFree reports whether an offer is the very file a library holds, free and
// handed out by the Hub itself. A different size means that one of them was changed.
func (p *Package) IsSameFree(offer Package) bool {
	return offer.Online != nil && offer.Online.CanDownload && strings.EqualFold(offer.Online.ID, OfferID(p.FileName)) &&
		offer.Size == p.Size && !IsPaid(offer.LicenseType) && !IsPaid(p.LicenseType)
}

func (p *planner) isFreeAgain(pkg *Package) bool {
	return slices.ContainsFunc(p.offers[pkg.family], func(offer *Package) bool { return pkg.IsSameFree(*offer) })
}

// noteKinds remembers why Cleanup suggested the files it handed over.
func (p *planner) noteKinds() {
	p.kinds = make(map[*Package]models.CleanupKind, len(p.Cleanup))
	for path, kind := range p.Cleanup {
		if pkg := p.at(path); pkg != nil {
			p.kinds[pkg] = kind
			p.onlyObtainable = p.onlyObtainable || kind.IsOnline()
		}
	}
}

// kindOf is why a file may go. Dependencies and further copies that come along with
// files that can be downloaded again have to meet the same condition.
func (p *planner) kindOf(pkg *Package) models.CleanupKind {
	kind := p.kinds[pkg]
	if kind == "" && p.onlyObtainable {
		return models.CleanupOnline
	}
	return kind
}

// nameKeepers pairs every file Cleanup suggested with the one that stays instead,
// so that the two can be compared right before deleting.
func (p *planner) nameKeepers() {
	going := make(map[*Package]bool)
	for _, row := range p.order {
		for _, c := range row.Copies {
			going[c.pkg] = c.State == Run
		}
	}
	for _, row := range p.order {
		for _, c := range row.Copies {
			c.Cleanup = p.kindOf(c.pkg)
			if keeper := p.keeperFor(c, going); keeper != nil {
				c.Keeper = keeper.Path
			}
		}
	}
}

func (p *planner) keeperFor(c *Copy, going map[*Package]bool) *Package {
	library := p.library(c.Library)
	switch c.Cleanup {
	case models.CleanupObsolete:
		return library.newerThan(c.pkg, going)
	case models.CleanupDuplicate:
		var best *Package
		for _, other := range library.byFamily[c.pkg.family] {
			if other != c.pkg && !going[other] && other.isComparable() && other.copySet() == c.pkg.copySet() && (best == nil || (other.IsEnabled && !best.IsEnabled)) {
				best = other
			}
		}
		return best
	}
	return nil
}
