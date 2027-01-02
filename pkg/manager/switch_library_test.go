package manager

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"yavam/pkg/gamefolder"
	"yavam/pkg/models"
	"yavam/pkg/services/jobs"
)

// gameLibrary is a library on a game folder with packages in and outside AddonPackages.
// Every package has content of its own, so that none can stand in for another.
func gameLibrary(t *testing.T) (m *Manager, game, packages string) {
	t.Helper()
	m, game = managerWithFolder(t)
	packages = makeGame(t, game)
	var files []string
	for _, path := range []string{
		"AddonPackages/A.Here.1.var", "AddonPackages/sub/A.Twice.1.var",
		"A.Loose.1.var", "A.Off.1.var.disabled", "downloads/A.Deep.1.var", "downloads/A.Loose.1.var",
		"A.Twice.1.var", "Saves/A.Saved.1.var", "Custom/stuff/A.Custom.1.var",
	} {
		files = append(files, writePackageFile(t, filepath.Join(game, filepath.FromSlash(path)), `{"creatorName":"A","packageName":"`+path+`"}`))
	}
	m.packageFilesChanged(files)
	return m, game, packages
}

func packagesOnDisk(t *testing.T, root string) map[string]string {
	t.Helper()
	found := make(map[string]string)
	if err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		content, err := os.ReadFile(path)
		relative, _ := filepath.Rel(root, path)
		found[filepath.ToSlash(relative)] = string(content)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	return found
}

// requireNothingLost compares the contents of all files, wherever they are now.
func requireNothingLost(t *testing.T, before, after map[string]string) {
	t.Helper()
	contents := func(files map[string]string) []string {
		var all []string
		for _, content := range files {
			all = append(all, content)
		}
		slices.Sort(all)
		return all
	}
	if !slices.Equal(contents(before), contents(after)) {
		t.Errorf("files were lost or changed: %d before, %d after", len(before), len(after))
	}
}

func movable(plan SwitchPlan) []string {
	var paths []string
	for _, outsider := range plan.Outsiders {
		if outsider.Stays == "" {
			paths = append(paths, outsider.Path)
		}
	}
	return paths
}

func planOf(t *testing.T, m *Manager, library string) SwitchPlan {
	t.Helper()
	plan, err := m.PlanSwitch(library)
	if err != nil {
		t.Fatal(err)
	}
	return plan
}

func TestPlanSwitchSaysWhatMovesAndWhy(t *testing.T) {
	m, game, packages := gameLibrary(t)
	plan := planOf(t, m, game)
	if plan.Kind != gamefolder.Game || filepath.Clean(plan.Target) != packages || plan.IsTwin {
		t.Errorf("%+v", plan)
	}
	stays := make(map[string]StayReason)
	for _, outsider := range plan.Outsiders {
		relative, _ := filepath.Rel(game, outsider.Path)
		stays[filepath.ToSlash(relative)] = outsider.Stays
	}
	for path, want := range map[string]StayReason{
		"A.Off.1.var.disabled": "", "downloads/A.Deep.1.var": "", "A.Twice.1.var": NameTaken,
		"Saves/A.Saved.1.var": InOwnFiles, "Custom/stuff/A.Custom.1.var": InOwnFiles,
	} {
		if got, isListed := stays[path]; !isListed || got != want {
			t.Errorf("%s: %q, want %q", path, got, want)
		}
	}
	// Two outsiders share a name: exactly one of them moves.
	if first, second := stays["A.Loose.1.var"], stays["downloads/A.Loose.1.var"]; first == second || first+second != NameTaken {
		t.Errorf("the same name twice: %q and %q", first, second)
	}
	if len(stays) != 7 {
		t.Errorf("outsiders %v", stays)
	}
}

func TestSwitchMovesPackagesAndKeepsTheLibrary(t *testing.T) {
	m, game, packages := gameLibrary(t)
	if err := m.UpdateLibrary(models.Library{Path: game, Label: "Main", IncludeSubfolders: true, IsVisible: true, CanEdit: true}); err != nil {
		t.Fatal(err)
	}
	if err := m.SetLibraryPassword(game, "secret one"); err != nil {
		t.Fatal(err)
	}
	var switched []string
	m.OnLibrarySwitched = func(from, to string) { switched = append(switched, from, to) }
	before := packagesOnDisk(t, game)

	id, err := m.SwitchToPackages(game, movable(planOf(t, m, game)))
	if err != nil {
		t.Fatal(err)
	}
	if status := finish(t, m, id); status.Finished != 3 || len(status.Failures) != 0 {
		t.Fatalf("%+v", status)
	}
	after := packagesOnDisk(t, game)
	requireNothingLost(t, before, after)
	for _, path := range []string{"AddonPackages/A.Loose.1.var", "AddonPackages/A.Off.1.var.disabled", "AddonPackages/A.Deep.1.var", "A.Twice.1.var", "Saves/A.Saved.1.var", "Custom/stuff/A.Custom.1.var"} {
		if after[path] == "" {
			t.Errorf("%s is missing", path)
		}
	}
	library, _ := m.LibraryAt(packages)
	if !m.IsConfiguredLibrary(packages) || m.IsConfiguredLibrary(game) || library.Label != "Main" || !library.CanEdit || !m.LibraryPasswordMatches(packages, "secret one") {
		t.Errorf("library %+v", library)
	}
	if len(switched) != 2 || m.PauseOf(packages).IsRefused {
		t.Errorf("announced %v, still paused %v", switched, m.PauseOf(packages))
	}
}

func TestOnlySwitchingMovesNothing(t *testing.T) {
	m, game, packages := gameLibrary(t)
	before := packagesOnDisk(t, game)
	if id, err := m.SwitchToPackages(game, nil); err != nil || id != "" {
		t.Fatalf("%q, %v", id, err)
	}
	for path, content := range packagesOnDisk(t, game) {
		if before[path] != content {
			t.Errorf("%s changed", path)
		}
	}
	if !m.IsConfiguredLibrary(packages) {
		t.Error("the library did not switch")
	}
}

func TestStoppedMoveLeavesTheLibraryUntilItIsContinued(t *testing.T) {
	m, game, packages := gameLibrary(t)
	before := packagesOnDisk(t, game)
	id := make(chan string, 1)
	isFirst := true
	relocate = func(ctx context.Context, from, to string, progress func(int64)) error {
		if isFirst {
			isFirst = false
			if err := m.Jobs.Stop(jobs.Host, <-id); err != nil {
				t.Error(err)
			}
		}
		return jobs.Relocate(ctx, from, to, progress)
	}
	t.Cleanup(func() { relocate = jobs.Relocate })

	started, err := m.SwitchToPackages(game, movable(planOf(t, m, game)))
	if err != nil {
		t.Fatal(err)
	}
	id <- started
	if status := finish(t, m, started); !status.IsStopped || status.Finished != 1 {
		t.Fatalf("%+v", status)
	}
	requireNothingLost(t, before, packagesOnDisk(t, game))
	if !m.IsConfiguredLibrary(game) || m.IsConfiguredLibrary(packages) {
		t.Error("the library switched although the move was stopped")
	}

	if err := m.Jobs.Continue(jobs.Host, started); err != nil {
		t.Fatal(err)
	}
	if status := finish(t, m, started); status.Finished != 3 {
		t.Fatalf("%+v", status)
	}
	requireNothingLost(t, before, packagesOnDisk(t, game))
	if !m.IsConfiguredLibrary(packages) {
		t.Error("the library did not switch after the rest was moved")
	}
}

func TestFileInUseOrTakenNameLeavesTheLibrary(t *testing.T) {
	m, game, packages := gameLibrary(t)
	plan := planOf(t, m, game)
	held, err := os.Open(filepath.Join(game, "downloads", "A.Deep.1.var"))
	if err != nil {
		t.Fatal(err)
	}
	defer held.Close()
	// The name was free when the user decided. The disabled form counts as well.
	writePackageFile(t, filepath.Join(packages, "A.Off.1.var"), `{"packageName":"came later"}`)
	before := packagesOnDisk(t, game)

	// The plan is made again, so the taken name is left out before anything starts.
	id, err := m.SwitchToPackages(game, movable(plan))
	if err != nil {
		t.Fatal(err)
	}
	status := finish(t, m, id)
	if status.Finished != 1 || len(status.Failures) != 1 || status.Failures[0].Trouble != jobs.Busy {
		t.Errorf("%+v", status)
	}
	requireNothingLost(t, before, packagesOnDisk(t, game))
	if !m.IsConfiguredLibrary(game) {
		t.Error("the library switched although a file is still outside")
	}

	// A name that is taken only while the job runs.
	late := filepath.Join(packages, "A.Late.1.var")
	writePackageFile(t, late, `{}`)
	source := writePackageFile(t, filepath.Join(game, "A.Late.1.var"), `{"packageName":"late"}`)
	info, err := os.Stat(source)
	if err != nil {
		t.Fatal(err)
	}
	err = moveItem(Outsider{Path: source, FileName: "A.Late.1.var", Size: info.Size()}, packages).Run(context.Background(), func(int64) {})
	if jobs.TroubleOf(err) != jobs.Taken {
		t.Errorf("a name taken at the last moment: %v", err)
	}
}

func TestSwitchLeavesOtherLibrariesAndOtherFoldersAlone(t *testing.T) {
	m, game, packages := gameLibrary(t)
	nested := filepath.Join(game, "downloads")
	if err := m.AddLibrary(nested); err != nil {
		t.Fatal(err)
	}
	for _, outsider := range planOf(t, m, game).Outsiders {
		if outsider.Folder == "downloads" && outsider.Stays != InOtherLibrary {
			t.Errorf("%+v", outsider)
		}
	}
	if err := m.AddLibrary(packages); err != nil {
		t.Fatal(err)
	}
	if !planOf(t, m, game).IsTwin {
		t.Error("AddonPackages is a library already")
	}
	if _, err := m.PlanSwitch(nested); !errors.Is(err, ErrNoSwitch) {
		t.Errorf("a library that is fine: %v", err)
	}
	if _, err := m.PlanSwitch(t.TempDir()); !errors.Is(err, ErrPathNotAllowed) {
		t.Errorf("a folder that is no library: %v", err)
	}
}

func TestPackagesAroundAGameNeverMove(t *testing.T) {
	m, around := managerWithFolder(t)
	packages := makeGame(t, filepath.Join(around, "game"))
	loose := writePackageFile(t, filepath.Join(around, "A.Loose.1.var"), `{}`)
	m.packageFilesChanged([]string{loose})
	plan := planOf(t, m, around)
	if plan.Kind != gamefolder.Above || len(plan.Outsiders) != 1 || plan.Outsiders[0].Stays != NotFromGame {
		t.Fatalf("%+v", plan)
	}
	if _, err := m.SwitchToPackages(around, []string{loose}); !errors.Is(err, ErrNothingToDo) {
		t.Errorf("moving it anyway: %v", err)
	}
	if _, err := m.SwitchToPackages(around, nil); err != nil || !m.IsConfiguredLibrary(packages) {
		t.Errorf("only switching: %v", err)
	}
	assertExists(t, loose)
}
