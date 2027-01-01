package manager

import (
	"archive/zip"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/jobs"
)

const jobWaitLimit = 10 * time.Second

func writePackageFile(t *testing.T, path, meta string) string {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	archive := zip.NewWriter(file)
	entry, err := archive.Create("meta.json")
	if err == nil {
		_, err = entry.Write([]byte(meta))
	}
	if err := errors.Join(err, archive.Close(), file.Close()); err != nil {
		t.Fatal(err)
	}
	return path
}

// twoLibraries is a manager with a look that needs a skin in the first library.
func twoLibraries(t *testing.T) (m *Manager, first, second string) {
	t.Helper()
	m, first = managerWithFolder(t)
	second = t.TempDir()
	if err := m.AddLibrary(second); err != nil {
		t.Fatal(err)
	}
	look := writePackageFile(t, filepath.Join(first, "A.Look.1.var"), `{"creatorName":"A","packageName":"Look","dependencies":{"A.Skin.latest":{}}}`)
	skin := writePackageFile(t, filepath.Join(first, "sub", "A.Skin.1.var"), `{"creatorName":"A","packageName":"Skin"}`)
	if err := m.library.Reindex(first, []string{look, skin}); err != nil {
		t.Fatal(err)
	}
	return m, first, second
}

func TestPlanSeesEveryChangeOfTheIndex(t *testing.T) {
	m, first, _ := twoLibraries(t)
	look := filepath.Join(first, "A.Look.1.var")
	request := actions.Request{Mode: actions.Disable, Paths: []string{look}, Targets: []string{first}}
	if keys := confirmedKeys(t, m, request); len(keys) != 1 {
		t.Fatalf("expected the look to be disabled, got %v", keys)
	}
	run(t, m, request)
	if keys := confirmedKeys(t, m, request); len(keys) != 0 {
		t.Fatalf("the plan still uses what was read before: %v", keys)
	}
}

func confirmedKeys(t *testing.T, m *Manager, request actions.Request) []string {
	t.Helper()
	plan, err := m.PlanAction(m.HostViewer(), request)
	if err != nil {
		t.Fatal(err)
	}
	var keys []string
	for _, row := range plan.Rows {
		for _, c := range row.Copies {
			if c.State == actions.Run {
				keys = append(keys, c.Key)
			}
		}
	}
	return keys
}

func finish(t *testing.T, m *Manager, id string) jobs.Status {
	t.Helper()
	deadline := time.Now().Add(jobWaitLimit)
	for time.Now().Before(deadline) {
		for _, status := range m.Jobs.List(jobs.Host) {
			if status.ID == id && status.State == jobs.Ended {
				return status
			}
		}
		time.Sleep(2 * time.Millisecond)
	}
	t.Fatalf("job %s did not end", id)
	return jobs.Status{}
}

func run(t *testing.T, m *Manager, request actions.Request) jobs.Status {
	t.Helper()
	id, err := m.StartAction(m.HostViewer(), request, confirmedKeys(t, m, request), nil)
	if err != nil {
		t.Fatal(err)
	}
	return finish(t, m, id)
}

func indexedFiles(t *testing.T, m *Manager, library string) []string {
	t.Helper()
	packages, err := m.GetCachedPackages(library)
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, pkg := range packages {
		names = append(names, pkg.FileName)
	}
	slices.Sort(names)
	return names
}

func TestActionsChangeTheFilesAndTheIndex(t *testing.T) {
	m, first, second := twoLibraries(t)
	changed := make(chan string, 16)
	m.OnLibraryChanged = func(path string) { changed <- path }
	look := filepath.Join(first, "A.Look.1.var")

	status := run(t, m, actions.Request{Mode: actions.Install, Paths: []string{look}, Targets: []string{second}, IncludeDependencies: true})
	if status.Finished != 2 {
		t.Fatalf("install: %+v", status)
	}
	if got := indexedFiles(t, m, second); !slices.Equal(got, []string{"A.Look.1.var", "A.Skin.1.var"}) {
		t.Fatalf("index after installing: %v", got)
	}
	if path := <-changed; filepath.Clean(path) != second {
		t.Errorf("changed %s, want %s", path, second)
	}

	run(t, m, actions.Request{Mode: actions.Disable, Paths: []string{look}, Targets: []string{first}})
	if got := indexedFiles(t, m, first); !slices.Equal(got, []string{"A.Look.1.var.disabled", "A.Skin.1.var"}) {
		t.Errorf("index after disabling: %v", got)
	}
	// The path the user picked is the one from before.
	run(t, m, actions.Request{Mode: actions.Enable, Paths: []string{look}, Targets: []string{first}})
	assertExists(t, look)
}

func TestOnlyConfirmedCopiesAreTouched(t *testing.T) {
	m, first, _ := twoLibraries(t)
	look := filepath.Join(first, "A.Look.1.var")
	request := actions.Request{Mode: actions.Disable, Paths: []string{look}, Targets: []string{first}, IncludeDependencies: true}

	id, err := m.StartAction(m.HostViewer(), request, []string{look}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if status := finish(t, m, id); status.Total != 1 {
		t.Fatalf("got %+v", status)
	}
	assertExists(t, filepath.Join(first, "sub", "A.Skin.1.var"))

	if _, err := m.StartAction(m.HostViewer(), request, nil, nil); !errors.Is(err, ErrNothingToDo) {
		t.Errorf("without confirmation: %v", err)
	}
}

func TestAFileThatChangedIsNotDeleted(t *testing.T) {
	m, first, _ := twoLibraries(t)
	look := filepath.Join(first, "A.Look.1.var")
	request := actions.Request{Mode: actions.Delete, Paths: []string{look}, Targets: []string{first}}
	keys := confirmedKeys(t, m, request)
	if err := os.WriteFile(look, []byte("something else"), 0o600); err != nil {
		t.Fatal(err)
	}
	id, err := m.StartAction(m.HostViewer(), request, keys, nil)
	if err != nil {
		t.Fatal(err)
	}
	if status := finish(t, m, id); len(status.Failures) != 1 || status.Failures[0].Trouble != jobs.Changed {
		t.Fatalf("got %+v", status)
	}
	assertExists(t, look)
}

func TestViewerCannotReachOtherLibraries(t *testing.T) {
	m, first, second := twoLibraries(t)
	viewer := m.HostViewer()
	viewer.Libraries = slices.DeleteFunc(viewer.Libraries, func(l models.Library) bool { return l.Path != second })
	look := filepath.Join(first, "A.Look.1.var")
	if _, err := m.StartAction(viewer, actions.Request{Mode: actions.Delete, Paths: []string{look}, Targets: []string{first}}, []string{look}, nil); !errors.Is(err, ErrNothingToDo) {
		t.Fatalf("got %v", err)
	}
	assertExists(t, look)
}

func zipNames(t *testing.T, path string) []string {
	t.Helper()
	archive, err := zip.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer archive.Close()
	var names []string
	for _, entry := range archive.File {
		names = append(names, entry.Name)
	}
	slices.Sort(names)
	return names
}

func TestSaveAsZipReplacesTheChosenFileOnlyWhenComplete(t *testing.T) {
	m, first, _ := twoLibraries(t)
	request := actions.Request{Mode: actions.Download, Paths: []string{filepath.Join(first, "A.Look.1.var")}, IncludeDependencies: true}
	bundle, err := m.PrepareBundle(m.HostViewer(), request, confirmedKeys(t, m, request))
	if err != nil {
		t.Fatal(err)
	}
	if bundle.Name != "A.Look.1.zip" {
		t.Errorf("name = %s", bundle.Name)
	}
	target := filepath.Join(t.TempDir(), "out.zip")
	writeFile(t, target, "old")
	if status := finish(t, m, m.SaveBundle(jobs.Host, bundle, target, "")); status.Finished != 1 {
		t.Fatalf("got %+v", status)
	}
	if got := zipNames(t, target); !slices.Equal(got, []string{"A.Look.1.var", "Dependencies/A.Skin.1.var"}) {
		t.Errorf("in the ZIP: %v", got)
	}

	if err := os.Remove(filepath.Join(first, "sub", "A.Skin.1.var")); err != nil {
		t.Fatal(err)
	}
	if status := finish(t, m, m.SaveBundle(jobs.Host, bundle, target, "")); len(status.Failures) != 1 || status.Failures[0].Trouble != jobs.Gone {
		t.Fatalf("with a file gone: %+v", status)
	}
	if got := zipNames(t, target); len(got) != 2 {
		t.Errorf("the earlier ZIP was damaged: %v", got)
	}
}

func TestPrepareBundleRefusesMoreThanTheLimit(t *testing.T) {
	m, first, _ := twoLibraries(t)
	viewer := m.HostViewer()
	for i := range viewer.Libraries {
		viewer.Libraries[i].HasBundleLimit, viewer.Libraries[i].BundleLimit, viewer.Libraries[i].BundleCountsDependencies = true, 1, true
	}
	request := actions.Request{Mode: actions.Download, Paths: []string{filepath.Join(first, "A.Look.1.var")}, IncludeDependencies: true}
	keys := confirmedKeys(t, m, request)
	if _, err := m.PrepareBundle(viewer, request, keys); !errors.Is(err, ErrOverLimit) {
		t.Fatalf("got %v, want ErrOverLimit", err)
	}
	if _, err := m.PrepareBundle(viewer, request, keys[:1]); err != nil {
		t.Fatalf("one package: %v", err)
	}
}

func TestDuplicateLibraryKeepsFoldersAndStaysHidden(t *testing.T) {
	m, first, _ := twoLibraries(t)
	target := t.TempDir()
	id, err := m.DuplicateLibrary(first, target, "Copy")
	if err != nil {
		t.Fatal(err)
	}
	finish(t, m, id)
	assertExists(t, filepath.Join(target, "sub", "A.Skin.1.var"))
	if library, _ := m.LibraryAt(target); library.IsVisible || library.Label != "Copy" {
		t.Errorf("got %+v", library)
	}
	if got := indexedFiles(t, m, target); len(got) != 2 {
		t.Errorf("index of the copy: %v", got)
	}
	if _, err := m.DuplicateLibrary(first, target, ""); !errors.Is(err, ErrFolderNotEmpty) {
		t.Errorf("into a folder with files: %v", err)
	}
	if _, err := m.DuplicateLibrary(first, filepath.Join(first, "sub"), ""); err == nil {
		t.Error("into itself")
	}
}

func TestBundleLibraryKeepsFolders(t *testing.T) {
	m, first, second := twoLibraries(t)
	bundle, err := m.BundleLibrary(first)
	if err != nil {
		t.Fatal(err)
	}
	target := filepath.Join(t.TempDir(), "all.zip")
	finish(t, m, m.SaveBundle(jobs.Host, bundle, target, "all"))
	if got := zipNames(t, target); !slices.Equal(got, []string{"A.Look.1.var", "sub/A.Skin.1.var"}) {
		t.Errorf("in the ZIP: %v", got)
	}
	if _, err := m.BundleLibrary(second); !errors.Is(err, ErrNothingToDo) {
		t.Errorf("an empty library: %v", err)
	}
}
