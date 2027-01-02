package actions

import (
	"slices"

	"yavam/pkg/models"
	"yavam/pkg/utils"
)

// PauseAdding keeps packages from being installed into a library.
func (c *Catalog) PauseAdding(libraryPath string) {
	if library := c.library(libraryPath); library != nil {
		library.isPaused = true
	}
}

// planInstall covers copying packages into other libraries, from this computer or
// from an online source.
func (p *planner) planInstall() {
	mayDownload := len(p.Offers) > 0

	var visit func(pkg *Package, parent, wanted string)
	visit = func(pkg *Package, parent, wanted string) {
		row := p.addRow(pkg, parent)
		if row == nil {
			return
		}
		for _, target := range p.Targets {
			if library := p.library(target); library != nil {
				row.Copies = append(row.Copies, p.copyInto(library, pkg, parent != "", wanted))
			}
		}
		if !p.IncludeDependencies {
			return
		}
		type need struct {
			pkg    *Package
			wanted string
		}
		var needs []need
		for _, declared := range pkg.dependencies {
			found := p.dependencyAnywhere(pkg, declared, mayDownload)
			if found == nil {
				row.Missing++
				continue
			}
			_, version := splitDependency(declared)
			needs = append(needs, need{found, version})
			if !slices.Contains(row.Needs, found.key) {
				row.Needs = append(row.Needs, found.key)
			}
		}
		for _, next := range needs {
			if !p.roots[next.pkg.key] {
				visit(next.pkg, row.Key, next.wanted)
			}
		}
	}
	for _, pkg := range p.picked {
		visit(pkg, "", "")
	}
}

func (p *planner) copyInto(library *library, pkg *Package, isDependency bool, wanted string) *Copy {
	c := &Copy{Key: library.Path + "|" + pkg.key, Library: library.Path, Path: pkg.Path, Size: pkg.Size, State: Run, Users: []*User{}, pkg: pkg}
	isPresent := slices.ContainsFunc(library.byKey[pkg.key], func(other *Package) bool {
		return pkg.IsCorrupt || !other.IsCorrupt || p.byPath[utils.CanonPath(other.Path)] != other
	})
	if unreadable := library.byKey[pkg.key]; !isPresent && len(unreadable) > 0 {
		c.Replaces, c.ReplacesSize = unreadable[0].Path, unreadable[0].Size
	}
	// A dependency is served by any version that fits.
	isServed := isDependency && newest(library.byFamily[pkg.family], func(other *Package) bool {
		return isReadable(other) && other.satisfies(wanted)
	}) != nil
	choice, isSet := p.Overrides[c.Key]
	switch {
	case isPresent || isServed:
		c.State, c.Reason = Locked, AlreadyThere
	case !library.CanEdit:
		c.State, c.Reason = Locked, NotPermitted
	case library.isPaused:
		c.State, c.Reason = Locked, AddingPaused
	case pkg.Online != nil && !pkg.Online.CanDownload:
		c.State, c.Reason = Locked, OnlyFromCreator
	case pkg.Online == nil && !p.mayDownloadFrom(pkg.Library):
		c.State, c.Reason = Locked, NotPermitted
	case pkg.IsCorrupt:
		c.State, c.Reason = Locked, CorruptFile
	case isSet && !choice:
		c.State, c.Reason = Skip, SkippedByUser
	}
	return c
}

func (p *planner) mayDownloadFrom(path string) bool {
	library := p.library(path)
	return library != nil && library.CanDownload
}

// dependencyAnywhere prefers, in this order: a fitting version beside the package,
// a fitting one in any library, a fitting download, and then any other version.
// What this computer has is never downloaded again.
func (p *planner) dependencyAnywhere(pkg *Package, declared string, mayDownload bool) *Package {
	family, wanted := splitDependency(declared)
	if family == pkg.family {
		return nil
	}
	var libraries []*library
	for _, library := range p.libraries {
		if utils.CanonPath(library.Path) == utils.CanonPath(pkg.Library) {
			libraries = slices.Insert(libraries, 0, library)
		} else {
			libraries = append(libraries, library)
		}
	}
	fits := func(candidate *Package) bool { return isReadable(candidate) && candidate.satisfies(wanted) }
	var offers []*Package
	if mayDownload {
		offers = p.offers[family]
	}

	for _, library := range libraries {
		if found := newest(library.byFamily[family], fits); found != nil {
			return found
		}
	}
	if offer := newest(offers, fits); offer != nil {
		return offer
	}
	for _, library := range libraries {
		if found := newest(library.byFamily[family], isReadable); found != nil {
			return found
		}
	}
	return newest(offers, isReadable)
}

// planDownload covers saving copies outside the libraries.
func (p *planner) planDownload() {
	var visit func(pkg *Package, parent string)
	visit = func(pkg *Package, parent string) {
		row := p.addRow(pkg, parent)
		if row == nil {
			return
		}
		c := &Copy{Key: pkg.Path, Library: pkg.Library, Path: pkg.Path, Size: pkg.Size, State: Run, Users: []*User{}, pkg: pkg}
		choice, isSet := p.Overrides[c.Key]
		switch {
		case pkg.Online != nil:
			c.State, c.Reason = Locked, NotPermitted
		case pkg.IsCorrupt:
			c.State, c.Reason = Locked, CorruptFile
		case !p.mayDownloadFrom(pkg.Library):
			c.State, c.Reason = Locked, NotPermitted
		case isSet && !choice:
			c.State, c.Reason = Skip, SkippedByUser
		}
		row.Copies = append(row.Copies, c)
		if !p.IncludeDependencies {
			return
		}
		var needs []*Package
		for _, declared := range pkg.dependencies {
			found := p.dependencyAnywhere(pkg, declared, false)
			if found == nil {
				row.Missing++
				continue
			}
			if !slices.Contains(row.Needs, found.key) {
				row.Needs = append(row.Needs, found.key)
				needs = append(needs, found)
			}
		}
		for _, next := range needs {
			if !p.roots[next.key] {
				visit(next, row.Key)
			}
		}
	}
	for _, pkg := range p.picked {
		visit(pkg, "")
	}
}

// Limit is how much of what one download may take from a library is used.
type Limit struct {
	Library string `json:"library"`
	Used    int    `json:"used"`
	Limit   int    `json:"limit"`
}

// limitOf returns how many packages one download may take, and false for no limit.
func (l *library) limitOf() (int, bool) {
	if !l.CanDownloadMany {
		return 1, true
	}
	return l.BundleLimit, l.HasBundleLimit
}

func (l *library) counts(row *Row) bool {
	return row.Parent == "" || l.BundleCountsDependencies || !l.CanDownloadMany
}

// IsOverLimit checks the copies left in a download plan against the libraries.
func IsOverLimit(plan *Plan, libraries []models.Library) bool {
	for _, settings := range libraries {
		source := &library{Library: settings}
		limit, isLimited := source.limitOf()
		taken := 0
		for _, row := range plan.Rows {
			if len(row.Copies) > 0 && row.Copies[0].Library == settings.Path && source.counts(row) {
				taken++
			}
		}
		if isLimited && taken > limit {
			return true
		}
	}
	return false
}

func (p *planner) limitUse() []Limit {
	limits := []Limit{}
	for _, library := range p.libraries {
		limit, isLimited := library.limitOf()
		if !isLimited {
			continue
		}
		used, isInvolved := 0, false
		for _, row := range p.order {
			if len(row.Copies) == 0 || row.Copies[0].State != Run || row.Copies[0].Library != library.Path {
				continue
			}
			isInvolved = true
			if library.counts(row) {
				used++
			}
		}
		if isInvolved {
			limits = append(limits, Limit{Library: library.Path, Used: used, Limit: limit})
		}
	}
	return limits
}

// fitting picks packages in the order they were chosen, each complete with what
// it needs, as long as they stay within the limits.
func (p *planner) fitting() []string {
	kept, used := make(map[string]bool), make(map[string]int)
	result := []string{}
	for _, root := range p.order {
		if root.Parent != "" || root.Copies[0].State != Run {
			continue
		}
		group := p.groupOf(root, kept)
		next := make(map[string]int)
		for _, row := range group {
			if p.library(row.Package.Library).counts(row) {
				next[row.Package.Library]++
			}
		}
		isOver := false
		for path, count := range next {
			limit, isLimited := p.library(path).limitOf()
			isOver = isOver || (isLimited && used[path]+count > limit)
		}
		if isOver {
			continue
		}
		for path, count := range next {
			used[path] += count
		}
		for _, row := range group {
			kept[row.Key] = true
			result = append(result, row.Key)
		}
	}
	return result
}

// groupOf returns a row and everything it needs that is not kept already.
func (p *planner) groupOf(root *Row, kept map[string]bool) []*Row {
	var group []*Row
	queue, seen := []*Row{root}, map[string]bool{}
	for len(queue) > 0 {
		row := queue[0]
		queue = queue[1:]
		if row == nil || seen[row.Key] || kept[row.Key] || row.Copies[0].State != Run {
			continue
		}
		seen[row.Key] = true
		group = append(group, row)
		for _, key := range row.Needs {
			queue = append(queue, p.rows[key])
		}
	}
	return group
}
