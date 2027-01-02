package actions

import (
	"errors"
	"path/filepath"
	"slices"
	"strings"

	"yavam/pkg/models"
	"yavam/pkg/services/ownfiles"
	"yavam/pkg/utils"
)

// Mode is what happens to the packages.
type Mode string

const (
	// Look only resolves the packages, for a window that has no action chosen yet.
	Look     Mode = "look"
	Enable   Mode = "enable"
	Disable  Mode = "disable"
	Delete   Mode = "delete"
	Install  Mode = "install"
	Download Mode = "download"
)

// State says whether an action reaches a copy.
type State string

const (
	Run  State = "run"
	Skip State = "skip"
	// Locked copies cannot take part.
	Locked State = "locked"
	// Available copies exist as well, but nobody asked to touch them.
	Available State = "available"
)

// Reason is why a copy is not reached, or what to know about it.
type Reason string

const (
	AlreadyThere    Reason = "already-there"
	AlreadyEnabled  Reason = "already-enabled"
	AlreadyDisabled Reason = "already-disabled"
	CorruptFile     Reason = "corrupt"
	SkippedByUser   Reason = "skipped"
	StillUsed       Reason = "used" // others depend on it; see Users
	NotPermitted    Reason = "not-permitted"
	// AddingPaused means that the game would not load packages from this library.
	AddingPaused    Reason = "adding-paused"
	OnlyFromCreator Reason = "from-creator"
	// NotOffered means that the Hub does not hand out this very file for free (any more).
	NotOffered Reason = "not-offered"
	// UsedByOwnFiles means that scenes, looks or presets of the user need it.
	UsedByOwnFiles Reason = "own-files"
	// OwnFilesUnread keeps dependencies nobody asked for while own files may still
	// need them.
	OwnFilesUnread Reason = "own-files-unread"
)

const maxUsersNamed = 50

var ErrUnknownMode = errors.New("unknown action")

// Request is what the user has chosen so far.
type Request struct {
	Mode Mode `json:"mode"`
	// Paths are the files the user picked. Offers are the ids of packages picked in
	// Discover, see Offer.ID.
	Paths  []string `json:"paths"`
	Offers []string `json:"offers"`
	// Targets are the libraries the action works in.
	Targets []string `json:"targets"`
	// Chosen are the targets the user ticked, as opposed to those the packages came
	// from. Only there are copies nobody picked included.
	Chosen              []string `json:"chosen"`
	IncludeDependencies bool     `json:"includeDependencies"`
	// IncludeUsed also takes packages that others depend on.
	IncludeUsed bool `json:"includeUsed"`
	// Overrides are single copies the user switched on or off, by Copy.Key.
	Overrides map[string]bool `json:"overrides"`
	// Cleanup says why Cleanup suggested deleting some of the paths. The reason is
	// verified again right before the file goes.
	Cleanup map[string]models.CleanupKind `json:"cleanup"`
}

// Copy is one file the action could reach. For Install it is the file to be made.
type Copy struct {
	Key       string  `json:"key"`
	Library   string  `json:"library"`
	Folder    string  `json:"folder"` // inside the library; empty for its top
	Path      string  `json:"filePath"`
	Size      int64   `json:"size"`
	State     State   `json:"state"`
	Reason    Reason  `json:"reason"`
	Users     []*User `json:"users"`
	UserCount int     `json:"userCount"`
	// OwnUse is set if own files of the user would miss the copy.
	OwnUse *OwnUse `json:"ownUse"`
	// HasTwin is true if the library holds the same file in another folder.
	HasTwin bool `json:"hasTwin"`
	// Replaces is the unreadable file whose place the new one takes, if any.
	Replaces     string `json:"replaces"`
	ReplacesSize int64  `json:"-"`
	// Cleanup is why Cleanup suggested the file, and Keeper what stays instead of it.
	Cleanup models.CleanupKind `json:"-"`
	Keeper  string             `json:"-"`

	pkg *Package
	// users are all of them, while Users names only the first.
	users []*Package
	loss  loss
}

// User is a package that depends on another one.
type User struct {
	Path    string `json:"filePath"`
	Creator string `json:"creator"`
	Name    string `json:"packageName"`
	Version string `json:"version"`
}

// Row is one package with all its copies.
type Row struct {
	Key     string   `json:"key"`
	Package *Package `json:"package"`
	// Parent is the row that brought this one as a dependency; empty for picked ones.
	Parent string  `json:"parent"`
	Copies []*Copy `json:"copies"`
	// Needs are the rows this package depends on directly.
	Needs []string `json:"needs"`
	// Missing counts dependencies that were found nowhere.
	Missing int `json:"missing"`
}

// Plan is the outcome of a request, if it ran now.
type Plan struct {
	Mode Mode   `json:"mode"`
	Rows []*Row `json:"rows"`
	// Presence says how many of the picked packages each library holds.
	Presence map[string]int `json:"presence"`
	// Unscanned libraries may hold packages that YAVAM does not know about, so
	// "nothing depends on it" cannot be trusted there.
	Unscanned []string `json:"unscanned"`
	Limits    []Limit  `json:"limits"`
	// Fitting are the rows that fit when a download exceeds a limit.
	Fitting []string `json:"fitting"`
	Removal *Removal `json:"removal,omitempty"`
	// OwnFiles says how far the user's own files were read.
	OwnFiles ownfiles.State `json:"ownFiles"`
}

type planner struct {
	*Catalog
	Request
	rows     map[string]*Row
	order    []*Row
	picked   []*Package
	isPicked map[*Package]bool
	roots    map[string]bool // keys of picked packages
	kinds    map[*Package]models.CleanupKind
	// onlyObtainable is set when files go because they can be downloaded again. Then
	// nothing that comes along may be lost either.
	onlyObtainable bool
}

// Build works out the plan for a request. Files that are gone are left out.
func (c *Catalog) Build(request Request) (*Plan, error) {
	p := &planner{Catalog: c, Request: request, rows: make(map[string]*Row), isPicked: make(map[*Package]bool), roots: make(map[string]bool)}
	for _, path := range request.Paths {
		if pkg := c.at(path); pkg != nil {
			p.pick(pkg)
		}
	}
	for _, id := range request.Offers {
		if pkg := c.offered(id); pkg != nil {
			p.pick(pkg)
		}
	}

	plan := &Plan{Mode: request.Mode, Unscanned: []string{}, Limits: []Limit{}, Fitting: []string{}, OwnFiles: c.own.state}
	switch request.Mode {
	case Look:
		p.planLook()
	case Enable, Disable:
		p.planInPlace()
	case Delete:
		p.noteKinds()
		p.planInPlace()
		p.nameKeepers()
	case Install:
		p.planInstall()
	case Download:
		p.planDownload()
	default:
		return nil, ErrUnknownMode
	}
	plan.Rows = p.order
	if plan.Rows == nil {
		plan.Rows = []*Row{}
	}
	plan.Presence = p.presence()
	switch request.Mode {
	case Disable, Delete:
		plan.Unscanned = p.unscannedTargets()
		if request.Mode == Delete {
			plan.Removal = p.describeRemoval()
		}
	case Download:
		plan.Limits, plan.Fitting = p.limitUse(), p.fitting()
	}
	return plan, nil
}

func (p *planner) pick(pkg *Package) {
	if p.isPicked[pkg] {
		return
	}
	p.isPicked[pkg] = true
	p.picked = append(p.picked, pkg)
	p.roots[pkg.key] = true
}

func (p *planner) isTarget(library string) bool { return containsPath(p.Targets, library) }

func containsPath(paths []string, path string) bool {
	return slices.ContainsFunc(paths, func(candidate string) bool { return utils.CanonPath(candidate) == utils.CanonPath(path) })
}

// addRow returns nil if the package already has a row.
func (p *planner) addRow(pkg *Package, parent string) *Row {
	if p.rows[pkg.key] != nil {
		return nil
	}
	row := &Row{Key: pkg.key, Package: pkg, Parent: parent, Needs: []string{}, Copies: []*Copy{}}
	p.rows[pkg.key] = row
	p.order = append(p.order, row)
	return row
}

func (p *planner) presence() map[string]int {
	held := make(map[string]int, len(p.libraries))
	for _, library := range p.libraries {
		for key := range p.roots {
			if slices.ContainsFunc(library.byKey[key], isReadable) {
				held[library.Path]++
			}
		}
	}
	return held
}

func (p *planner) unscannedTargets() []string {
	unscanned := []string{}
	for _, library := range p.libraries {
		if library.LastScannedAt == 0 && p.isTarget(library.Path) {
			unscanned = append(unscanned, library.Path)
		}
	}
	return unscanned
}

func (p *planner) planLook() {
	for _, pkg := range p.picked {
		if row := p.addRow(pkg, ""); row != nil {
			row.Copies = p.copiesOf(pkg, true)
		}
	}
}

// copiesOf lists every copy of a package. In the library a picked file came from,
// only the picked files count, never a duplicate next to them.
func (p *planner) copiesOf(pkg *Package, isPickedPackage bool) []*Copy {
	copies := []*Copy{}
	if pkg.Online != nil {
		return copies
	}
	for _, library := range p.libraries {
		var found, picked []*Package
		for _, candidate := range library.byKey[pkg.key] {
			if p.byPath[utils.CanonPath(candidate.Path)] != candidate {
				continue
			}
			found = append(found, candidate)
			if p.isPicked[candidate] {
				picked = append(picked, candidate)
			}
		}
		if isPickedPackage && len(picked) > 0 {
			found = picked
		}
		for _, candidate := range found {
			copies = append(copies, &Copy{
				Key: candidate.Path, Library: library.Path, Folder: folderOf(candidate), Path: candidate.Path, Size: candidate.Size,
				State: Skip, Users: []*User{}, HasTwin: len(library.byKey[pkg.key]) > 1, pkg: candidate,
			})
		}
	}
	return copies
}

func folderOf(pkg *Package) string {
	relative, err := filepath.Rel(pkg.Library, filepath.Dir(pkg.Path))
	if err != nil || relative == "." {
		return ""
	}
	return filepath.ToSlash(relative)
}

func (p *planner) lockInPlace(pkg *Package, library *library) Reason {
	switch {
	case !library.CanEdit:
		return NotPermitted
	case p.Mode == Enable && pkg.IsCorrupt:
		return CorruptFile
	case p.Mode == Enable && pkg.IsEnabled:
		return AlreadyEnabled
	case p.Mode == Disable && !pkg.IsEnabled:
		return AlreadyDisabled
	case p.kindOf(pkg).IsOnline() && !p.isFreeAgain(pkg):
		return NotOffered
	case p.kinds[pkg] == models.CleanupOnline && len(p.usersOf(pkg)) > 0:
		return StillUsed
	case p.kinds[pkg] == models.CleanupOnline && p.isMissedByOwnFiles(pkg):
		return UsedByOwnFiles
	}
	return ""
}

// planInPlace covers the actions that change files where they are.
func (p *planner) planInPlace() {
	brought := p.broughtDependencies()
	isAsked := func(c *Copy) bool {
		if p.roots[c.pkg.key] {
			return p.isPicked[c.pkg] || containsPath(p.Chosen, c.Library)
		}
		return brought[c.pkg]
	}

	var visit func(pkg *Package, parent string)
	visit = func(pkg *Package, parent string) {
		row := p.addRow(pkg, parent)
		if row == nil {
			return
		}
		row.Copies = p.copiesOf(pkg, parent == "")
		for _, c := range row.Copies {
			if reason := p.lockInPlace(c.pkg, p.library(c.Library)); reason != "" {
				c.State, c.Reason = Locked, reason
			}
		}
		if !p.IncludeDependencies {
			return
		}
		var needs []*Package
		for _, c := range row.Copies {
			if p.isTarget(c.Library) && isAsked(c) {
				needs = append(needs, p.library(c.Library).dependenciesOf(c.pkg)...)
			}
		}
		for _, need := range needs {
			if !slices.Contains(row.Needs, need.key) {
				row.Needs = append(row.Needs, need.key)
			}
		}
		for _, need := range needs {
			if !p.roots[need.key] {
				visit(need, row.Key)
			}
		}
	}
	for _, pkg := range p.picked {
		visit(pkg, "")
	}
	p.decideInPlace(isAsked)
}

// broughtDependencies follows the picked copies inside their own libraries. What
// another library holds of a dependency is not part of this.
func (p *planner) broughtDependencies() map[*Package]bool {
	brought := make(map[*Package]bool)
	if !p.IncludeDependencies {
		return brought
	}
	for _, library := range p.libraries {
		if !p.isTarget(library.Path) {
			continue
		}
		var queue []*Package
		for key := range p.roots {
			for _, pkg := range library.byKey[key] {
				if p.isPicked[pkg] || containsPath(p.Chosen, library.Path) {
					queue = append(queue, pkg)
				}
			}
		}
		for len(queue) > 0 {
			pkg := queue[len(queue)-1]
			queue = queue[:len(queue)-1]
			for _, dependency := range library.dependenciesOf(pkg) {
				if !brought[dependency] {
					brought[dependency] = true
					queue = append(queue, dependency)
				}
			}
		}
	}
	return brought
}

func (p *planner) decideInPlace(isAsked func(*Copy) bool) {
	var copies []*Copy
	for _, row := range p.order {
		copies = append(copies, row.Copies...)
	}
	isWanted := func(c *Copy) bool {
		if choice, isSet := p.Overrides[c.Key]; isSet {
			return choice
		}
		return p.isTarget(c.Library) && isAsked(c)
	}

	affected := make(map[*Package]bool)
	for _, c := range copies {
		if c.State != Locked && isWanted(c) {
			affected[c.pkg] = true
		}
	}
	// Keeping a package can make what it depends on needed again, so this repeats
	// until nothing changes.
	users, losses := make(map[*Copy][]*Package), make(map[*Copy]loss)
	for hasChanged := p.Mode != Enable; hasChanged; {
		hasChanged = false
		for _, c := range copies {
			if !affected[c.pkg] {
				continue
			}
			users[c] = p.library(c.Library).usersLeftBehind(c.pkg, affected)
			isPickedAnyway := p.kinds[c.pkg] == models.CleanupOnlineNeeded
			if isPickedAnyway {
				users[c] = append(users[c], p.usersElsewhere(c.pkg, affected)...)
			}
			losses[c] = p.lossOf(c.pkg, affected, p.Mode == Disable)
			isMissed := len(users[c]) > 0 || len(losses[c].files()) > 0 || p.isOwnUseOpen(c)
			if !isMissed || p.IncludeUsed || isPickedAnyway || p.Overrides[c.Key] {
				continue
			}
			delete(affected, c.pkg)
			hasChanged = true
		}
	}

	for _, c := range copies {
		switch {
		case affected[c.pkg]:
			c.State = Run
		case c.State == Locked || isWanted(c):
		case p.isTarget(c.Library) && isAsked(c):
			c.Reason = SkippedByUser
		default:
			c.State = Available
		}
		if c.State == Locked {
			continue
		}
		c.describeUsers(users[c])
		c.loss = losses[c]
		if c.OwnUse = p.describeOwn(c.loss.files()); c.Reason != "" {
			continue
		}
		if c.OwnUse != nil {
			c.Reason = UsedByOwnFiles
		} else if c.State == Skip && p.isOwnUseOpen(c) {
			c.Reason = OwnFilesUnread
		}
	}
}

// isOwnUseOpen is true for a dependency that comes along although own files might
// need it. What the user picked is their own decision.
func (p *planner) isOwnUseOpen(c *Copy) bool {
	return p.IsOwnUseUnknown() && !p.roots[c.pkg.key] && !c.pkg.IsCorrupt
}

func (c *Copy) describeUsers(users []*Package) {
	if len(users) == 0 {
		return
	}
	c.Reason, c.UserCount, c.users = StillUsed, len(users), users
	for _, user := range users[:min(len(users), maxUsersNamed)] {
		c.Users = append(c.Users, userOf(user))
	}
}

// usersLeftBehind returns the packages of the same library that would miss pkg,
// unless another file can stand in. A corrupt file helps nobody.
func (l *library) usersLeftBehind(pkg *Package, affected map[*Package]bool) []*Package {
	if pkg.IsCorrupt {
		return nil
	}
	canStandIn := func(other *Package) bool {
		return other != pkg && !other.IsCorrupt && !affected[other] && (other.IsEnabled || !pkg.IsEnabled)
	}
	if slices.ContainsFunc(l.byKey[pkg.key], canStandIn) {
		return nil
	}
	isReplaced := slices.ContainsFunc(l.byFamily[pkg.family], func(other *Package) bool {
		return canStandIn(other) && other.version >= pkg.version
	})
	var left []*Package
	for _, user := range l.users[pkg.family] {
		if affected[user] || user.IsCorrupt || slices.Contains(left, user) {
			continue
		}
		if !isReplaced || user.asksForExactly(pkg) {
			left = append(left, user)
		}
	}
	return left
}

// asksForExactly is true if the user names this very version, so that a newer one
// may not do.
func (p *Package) asksForExactly(dependency *Package) bool {
	return slices.ContainsFunc(p.dependencies, func(declared string) bool {
		family, wanted := splitDependency(declared)
		return family == dependency.family && wanted == strings.ToLower(dependency.Version)
	})
}
