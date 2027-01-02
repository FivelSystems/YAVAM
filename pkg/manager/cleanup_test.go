package manager

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"testing"

	"yavam/pkg/hub"
	"yavam/pkg/hub/hubtest"
	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/discover"
	"yavam/pkg/services/jobs"
)

func duplicateOf(path, keeper string, size int) models.CleanupItem {
	return models.CleanupItem{FilePath: path, Kind: models.CleanupDuplicate, Size: int64(size), KeeperPath: keeper}
}

func cleaningUp(library string, kind models.CleanupKind, paths ...string) actions.Request {
	request := actions.Request{Mode: actions.Delete, Paths: paths, Targets: []string{library}, Cleanup: make(map[string]models.CleanupKind)}
	for _, path := range paths {
		request.Cleanup[path] = kind
	}
	return request
}

func TestACopyGoesOnlyIfTheOtherOneIsTheSame(t *testing.T) {
	m, library := managerWithFolder(t)
	trash := &recordingSystemService{}
	m.system = trash
	meta := `{"creatorName":"A","packageName":"Look"}`
	if err := os.MkdirAll(filepath.Join(library, "looks"), 0o755); err != nil {
		t.Fatal(err)
	}
	extra := writePackageFile(t, filepath.Join(library, "A.Look.1.var"), meta)
	keeper := writePackageFile(t, filepath.Join(library, "looks", "A.Look.1.var"), meta)
	if err := m.library.Reindex(library, []string{extra, keeper}); err != nil {
		t.Fatal(err)
	}
	content, err := os.ReadFile(keeper)
	if err != nil {
		t.Fatal(err)
	}

	edited := slices.Clone(content)
	edited[len(edited)-1] ^= 1
	if err := os.WriteFile(keeper, edited, 0o644); err != nil {
		t.Fatal(err)
	}
	status := run(t, m, cleaningUp(library, models.CleanupDuplicate, extra))
	if len(status.Failures) != 1 || status.Failures[0].Trouble != jobs.Differs || len(trash.trashed) != 0 {
		t.Fatalf("a copy that differs: %+v, trashed %v", status, trash.trashed)
	}

	if err := os.WriteFile(keeper, content, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := m.library.Reindex(library, []string{extra, keeper}); err != nil {
		t.Fatal(err)
	}
	if status := run(t, m, cleaningUp(library, models.CleanupDuplicate, extra)); status.Finished != 1 || !slices.Equal(trash.trashed, []string{extra}) {
		t.Fatalf("%+v, trashed %v", status, trash.trashed)
	}
}

func TestOverlappingCleanupsNeverRemoveEveryCopy(t *testing.T) {
	m, sys, libraryDir, _ := newManagerWithLibrary(t)
	first := filepath.Join(libraryDir, "A.B.1.var")
	second := filepath.Join(libraryDir, "A.B.1.var.disabled")
	writeFile(t, first, "same")
	writeFile(t, second, "same")

	var requests sync.WaitGroup
	for range 10 {
		for _, item := range []models.CleanupItem{duplicateOf(first, second, 4), duplicateOf(second, first, 4)} {
			requests.Add(1)
			go func() {
				defer requests.Done()
				_ = m.deleteVerified(context.Background(), item)
			}()
		}
	}
	requests.Wait()
	if len(sys.trashed) != 1 {
		t.Fatalf("expected one copy to stay, deleted %v", sys.trashed)
	}
}

func TestAMissingFileIsNotReplacedByItsTwin(t *testing.T) {
	m, sys, libraryDir, _ := newManagerWithLibrary(t)
	keeper := filepath.Join(libraryDir, "A.B.1.var.disabled")
	writeFile(t, keeper, "same")
	err := m.deleteVerified(context.Background(), duplicateOf(filepath.Join(libraryDir, "A.B.1.var"), keeper, 4))
	if jobs.TroubleOf(err) != jobs.Gone || len(sys.trashed) != 0 {
		t.Fatalf("got %v, trashed %v", err, sys.trashed)
	}
}

func errorOf[Result any](_ Result, err error) error { return err }

func TestCleanupIsForLibrariesTheViewerMayChange(t *testing.T) {
	m, library := managerWithFolder(t)
	viewer := m.HostViewer()
	viewer.Libraries[0].CanEdit = false
	for name, err := range map[string]error{
		"read only": errorOf(m.FindCleanup(context.Background(), viewer, actions.CleanupQuery{Library: library})),
		"unknown":   errorOf(m.FindCleanup(context.Background(), m.HostViewer(), actions.CleanupQuery{Library: t.TempDir()})),
	} {
		if !errors.Is(err, ErrPathNotAllowed) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if result, err := m.FindCleanup(context.Background(), m.HostViewer(), actions.CleanupQuery{Library: library}); err != nil || result.IsScanned {
		t.Errorf("a library that was never read: %+v, %v", result, err)
	}
}

func TestOnlyWhatTheHubOffersRightNowGoes(t *testing.T) {
	m, library, source := onlineLibrary(t)
	trash := &recordingSystemService{}
	m.system = trash
	skin := writePackageFile(t, filepath.Join(library, "D.Skin.1.var"), `{"creatorName":"D","packageName":"Skin","licenseType":"CC BY"}`)
	if err := m.library.Reindex(library, []string{skin}); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(skin)
	if err != nil {
		t.Fatal(err)
	}
	source.Resources = append(source.Resources, hub.Resource{ID: 9, Files: []hub.File{hubtest.File("D.Skin.1", int(info.Size()))}})
	request := cleaningUp(library, models.CleanupOnline, skin)

	if _, err := m.FindFreeAgain(context.Background(), m.HostViewer(), library); !errors.Is(err, ErrOnlineOff) {
		t.Errorf("before going online: %v", err)
	}
	if keys := confirmedKeys(t, m, request); len(keys) != 0 {
		t.Errorf("offline: %v", keys)
	}
	if err := m.SetOnline(true); err != nil {
		t.Fatal(err)
	}
	if found, err := m.FindFreeAgain(context.Background(), m.HostViewer(), library); err != nil || !slices.Equal(found.Files, []discover.FreeFile{{Path: skin}}) {
		t.Fatalf("%+v, %v", found, err)
	}
	offered := source.Resources
	source.Resources = offered[:1]
	if keys := confirmedKeys(t, m, request); len(keys) != 0 {
		t.Errorf("taken down meanwhile: %v", keys)
	}
	source.Resources = offered

	paid := hubtest.File("D.Skin.1", int(info.Size()))
	paid.License = "PC"
	kinds := []models.CleanupKind{models.CleanupOnline, models.CleanupOnlineNeeded}
	for name, test := range map[string]struct {
		change func()
		want   jobs.Trouble
	}{
		"taken down after the confirmation": {func() { source.Resources = offered[:1] }, jobs.Unobtainable},
		"replaced by another file":          {func() { source.IsChanged = true }, jobs.Unobtainable},
		"sold since": {func() {
			source.Resources = append(slices.Clone(offered[:1]), hub.Resource{ID: 9, Files: []hub.File{paid}})
		}, jobs.Unobtainable},
		"no answer": {func() { source.IsDown = true }, jobs.Offline},
	} {
		test.change()
		for _, kind := range kinds {
			err := m.deleteVerified(context.Background(), models.CleanupItem{FilePath: skin, Kind: kind, Size: info.Size()})
			if jobs.TroubleOf(err) != test.want || len(trash.trashed) != 0 {
				t.Errorf("%s as %s: %v, trashed %v", name, kind, err, trash.trashed)
			}
		}
		source.Resources, source.IsChanged, source.IsDown = offered, false, false
	}
	if status := run(t, m, request); status.Finished != 1 || !slices.Equal(trash.trashed, []string{skin}) {
		t.Errorf("%+v, trashed %v", status, trash.trashed)
	}
}
