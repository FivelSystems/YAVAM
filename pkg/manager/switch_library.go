package manager

import (
	"context"
	"errors"
	"log"
	"os"
	"path/filepath"

	"yavam/pkg/gamefolder"
	"yavam/pkg/models"
	"yavam/pkg/services/jobs"
	"yavam/pkg/utils"
)

const kindSwitch = "switch"

// ErrNoSwitch is returned for libraries that are fine, or that have no AddonPackages
// to switch to.
var ErrNoSwitch = errors.New("there is no AddonPackages folder to switch this library to")

// StayReason is why a package is not moved into AddonPackages.
type StayReason string

const (
	// NameTaken means that AddonPackages has this package already.
	NameTaken StayReason = "taken"
	// InOwnFiles packages lie in folders that YAVAM only reads.
	InOwnFiles StayReason = "own-files"
	// InOtherLibrary packages belong to a library inside this one.
	InOtherLibrary StayReason = "other-library"
	// NotFromGame packages may not belong to the game at all.
	NotFromGame StayReason = "not-from-game"
)

// Outsider is a package of the library that lies outside AddonPackages.
type Outsider struct {
	Path     string `json:"filePath"`
	FileName string `json:"fileName"`
	// Folder is relative to the library, and empty for its top.
	Folder string `json:"folder"`
	Size   int64  `json:"size"`
	// Stays is empty for packages that can be moved.
	Stays StayReason `json:"stays"`
}

// SwitchPlan is what happens if a library on a folder of the game switches to
// AddonPackages.
type SwitchPlan struct {
	Kind   gamefolder.Kind `json:"kind"`
	Target string          `json:"target"`
	// IsTwin is set if AddonPackages is a library already.
	IsTwin bool `json:"isTwin"`
	// IsUnscanned is set if there may be packages that YAVAM does not know about.
	IsUnscanned bool       `json:"isUnscanned"`
	Outsiders   []Outsider `json:"outsiders"`
}

// relocate is a test seam.
var relocate = jobs.Relocate

// PlanSwitch works out what switching the library to AddonPackages would do.
func (m *Manager) PlanSwitch(libraryPath string) (SwitchPlan, error) {
	library, found := m.LibraryAt(libraryPath)
	if !found || utils.CanonPath(library.Path) != utils.CanonPath(libraryPath) {
		return SwitchPlan{}, ErrPathNotAllowed
	}
	check := m.PauseOf(library.Path)
	if check.Suggestion == "" {
		return SwitchPlan{}, ErrNoSwitch
	}
	packages, err := m.indexedPackages(library.Path, nil)
	if err != nil {
		return SwitchPlan{}, err
	}
	plan := SwitchPlan{
		Kind: check.Kind, Target: check.Suggestion, IsTwin: m.IsConfiguredLibrary(check.Suggestion),
		IsUnscanned: library.LastScannedAt == 0, Outsiders: []Outsider{},
	}
	taken := make(map[string]bool)
	for _, pkg := range packages {
		if identity, ok := utils.PackageIdentity(pkg.FileName); ok && utils.IsInsideFolder(pkg.FilePath, plan.Target) {
			taken[identity] = true
		}
	}
	for _, pkg := range packages {
		if !utils.IsInsideFolder(pkg.FilePath, plan.Target) {
			plan.Outsiders = append(plan.Outsiders, m.outsiderOf(library, plan, pkg, taken))
		}
	}
	return plan, nil
}

// outsiderOf also claims the name of a package that will move, so that of two with the
// same name only the first does.
func (m *Manager) outsiderOf(library models.Library, plan SwitchPlan, pkg models.VarPackage, taken map[string]bool) Outsider {
	outsider := Outsider{Path: pkg.FilePath, FileName: pkg.FileName, Size: pkg.Size}
	if folder, err := filepath.Rel(library.Path, filepath.Dir(pkg.FilePath)); err == nil && folder != "." {
		outsider.Folder = filepath.ToSlash(folder)
	}
	identity, _ := utils.PackageIdentity(pkg.FileName)
	owner, _ := m.LibraryAt(pkg.FilePath)
	switch {
	case utils.CanonPath(owner.Path) != utils.CanonPath(library.Path):
		outsider.Stays = InOtherLibrary
	case plan.Kind != gamefolder.Game:
		outsider.Stays = NotFromGame
	case gamefolder.HoldsOwnFiles(pkg.FilePath, library.Path):
		outsider.Stays = InOwnFiles
	case taken[identity] || isNameTaken(filepath.Join(plan.Target, pkg.FileName)):
		outsider.Stays = NameTaken
	default:
		taken[identity] = true
	}
	return outsider
}

// isNameTaken also counts the disabled form of a package, or the enabled one.
func isNameTaken(path string) bool {
	for _, name := range []string{path, utils.ToggledPackagePath(path)} {
		if _, err := os.Lstat(name); err == nil {
			return true
		}
	}
	return false
}

// SwitchToPackages makes a library read AddonPackages of its game instead. The files
// in moves, which the user confirmed, are moved there first. It returns the job that
// does so, or "" if there is nothing to move. The library only switches once all of
// them have arrived.
func (m *Manager) SwitchToPackages(libraryPath string, moves []string) (string, error) {
	if m.Jobs.Uses(libraryPath) {
		return "", ErrLibraryBusy
	}
	plan, err := m.PlanSwitch(libraryPath)
	if err != nil {
		return "", err
	}
	library, _ := m.LibraryAt(libraryPath)
	if len(moves) == 0 {
		return "", m.switchNow(library.Path, plan.Target)
	}

	agreed := make(map[string]bool, len(moves))
	for _, path := range moves {
		agreed[utils.CanonPath(path)] = true
	}
	job := jobs.Plan{Owner: jobs.Host, Kind: kindSwitch, Subject: libraryName(library), Lane: jobs.Disk, Targets: []string{library.Path}}
	for _, outsider := range plan.Outsiders {
		if outsider.Stays == "" && agreed[utils.CanonPath(outsider.Path)] {
			job.Items = append(job.Items, moveItem(outsider, plan.Target))
		}
	}
	if len(job.Items) == 0 {
		return "", ErrNothingToDo
	}
	arrived := 0
	job.OnEnd = func(finished []jobs.Item) {
		paths := make([]string, 0, 2*len(finished))
		for _, item := range finished {
			paths = append(paths, item.Key, item.Changes)
		}
		m.packageFilesChanged(paths)
		if arrived += len(finished); arrived < len(job.Items) {
			return
		}
		if err := m.switchNow(library.Path, plan.Target); err != nil {
			log.Printf("[Manager] Could not switch a library to AddonPackages: %v", err)
		}
	}
	return m.Jobs.Start(job), nil
}

func moveItem(outsider Outsider, folder string) jobs.Item {
	target := filepath.Join(folder, outsider.FileName)
	return jobs.Item{
		Name: outsider.FileName, Key: outsider.Path, Size: outsider.Size, Changes: target,
		Run: func(ctx context.Context, progress func(int64)) error {
			info, err := os.Lstat(outsider.Path)
			if err != nil {
				return err
			}
			if info.Size() != outsider.Size {
				return jobs.Because(jobs.Changed, errors.New("the file changed since it was last read"))
			}
			if isNameTaken(target) {
				return jobs.Because(jobs.Taken, errors.New("the package is already there"))
			}
			return relocate(ctx, outsider.Path, target, progress)
		},
	}
}

// switchNow keeps everything about the library except what its old folder held.
func (m *Manager) switchNow(from, to string) error {
	if err := requireFolder(to); err != nil {
		return err
	}
	if err := gamefolder.Refusal(to); err != nil {
		return err
	}
	if err := m.db.MoveLibrary(from, filepath.Clean(to)); err != nil {
		return err
	}
	m.scans.cancelScansOf(from)
	id, _, err := m.db.LibraryID(to)
	if err == nil {
		err = m.db.ForgetPackagesOf(id)
	}
	if err != nil {
		log.Printf("[Manager] Could not clear the index of a library that switched: %v", err)
	}
	if m.OnLibrarySwitched != nil {
		m.OnLibrarySwitched(from, to)
	}
	return nil
}
