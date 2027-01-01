package manager

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"yavam/pkg/hub"
	"yavam/pkg/hub/hubtest"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/config"
	"yavam/pkg/services/discover"
	"yavam/pkg/services/jobs"
)

// onlineLibrary is a library whose look needs a hat that only the Hub has.
func onlineLibrary(t *testing.T) (m *Manager, library string, source *hubtest.Hub) {
	t.Helper()
	m, library = managerWithFolder(t)
	settings, err := config.NewFileConfigService(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	m.config = settings
	content, err := os.ReadFile(writePackageFile(t, filepath.Join(t.TempDir(), "x.var"), `{"creatorName":"C","packageName":"Hat"}`))
	if err != nil {
		t.Fatal(err)
	}
	source = &hubtest.Hub{Content: content, Resources: []hub.Resource{
		{ID: 3, Downloadable: true, Files: []hub.File{hubtest.File("C.Hat.2", len(content))}},
	}}
	m.online = newOnline(source)
	look := writePackageFile(t, filepath.Join(library, "A.Look.1.var"), `{"creatorName":"A","packageName":"Look","dependencies":{"C.Hat.latest":{}}}`)
	if err := m.library.Reindex(library, []string{look}); err != nil {
		t.Fatal(err)
	}
	return m, library, source
}

func installHat(library string) actions.Request {
	return actions.Request{Mode: actions.Install, Offers: []string{"C.Hat.2"}, Targets: []string{library}, IncludeDependencies: true}
}

func TestNothingIsAskedBeforeGoingOnline(t *testing.T) {
	m, library, source := onlineLibrary(t)
	look := filepath.Join(library, "A.Look.1.var")
	if _, err := m.BrowseOnline(context.Background(), m.HostViewer(), discover.Query{}); !errors.Is(err, ErrOnlineOff) {
		t.Errorf("browse: %v", err)
	}
	if _, err := m.FindMissing(context.Background(), m.HostViewer(), look, true); !errors.Is(err, ErrOnlineOff) {
		t.Errorf("find missing: %v", err)
	}
	if _, err := m.PlanAction(m.HostViewer(), installHat(library)); !errors.Is(err, ErrOnlineOff) {
		t.Errorf("install: %v", err)
	}
	if needs, err := m.FindMissing(context.Background(), m.HostViewer(), look, false); err != nil || len(needs) != 1 {
		t.Errorf("searching the libraries must work offline: %v, %v", needs, err)
	}
	if len(source.Asked) != 0 {
		t.Errorf("asked %v", source.Asked)
	}
}

func TestInstallFromTheHub(t *testing.T) {
	m, library, source := onlineLibrary(t)
	if err := m.SetOnline(true); err != nil {
		t.Fatal(err)
	}
	hat := filepath.Join(library, "C.Hat.2.var")

	for failure, want := range map[error]jobs.Trouble{hub.ErrUnreachable: jobs.Offline, hub.ErrNotOffered: jobs.Gone, hub.ErrDamaged: jobs.Damaged} {
		source.Failure = failure
		status := run(t, m, installHat(library))
		if len(status.Failures) != 1 || status.Failures[0].Trouble != want {
			t.Errorf("%v: %+v", failure, status)
		}
		if entries, _ := os.ReadDir(library); len(entries) != 1 {
			t.Fatalf("%v left something behind: %v", failure, entries)
		}
	}

	source.Failure = nil
	if status := run(t, m, installHat(library)); status.Finished != 1 {
		t.Fatalf("install: %+v", status)
	}
	if content, err := os.ReadFile(hat); err != nil || len(content) != len(source.Content) {
		t.Fatalf("%d bytes, %v", len(content), err)
	}
	if keys := confirmedKeys(t, m, installHat(library)); len(keys) != 0 {
		t.Errorf("it would be downloaded again: %v", keys)
	}
}

func TestPlansGoOnWhileTheHubIsDown(t *testing.T) {
	m, library, source := onlineLibrary(t)
	if err := m.SetOnline(true); err != nil {
		t.Fatal(err)
	}
	source.IsDown = true
	request := actions.Request{Mode: actions.Disable, Paths: []string{filepath.Join(library, "A.Look.1.var")}, Offers: []string{"C.Hat.2"}, Targets: []string{library}}
	if keys := confirmedKeys(t, m, request); len(keys) != 1 {
		t.Errorf("keys = %v", keys)
	}
	if _, err := m.PlanAction(m.HostViewer(), installHat(library)); !errors.Is(err, hub.ErrUnreachable) {
		t.Errorf("install: %v", err)
	}
}

func TestABrokenFileIsReplacedOnlyByACompleteOne(t *testing.T) {
	m, library, source := onlineLibrary(t)
	trash := &recordingSystemService{}
	m.system = trash
	if err := m.SetOnline(true); err != nil {
		t.Fatal(err)
	}
	broken := filepath.Join(library, "sub", "C.Hat.2.var")
	if err := errors.Join(os.MkdirAll(filepath.Dir(broken), 0o755), os.WriteFile(broken, []byte("cut off"), 0o644), m.library.Reindex(library, []string{broken})); err != nil {
		t.Fatal(err)
	}

	source.Failure = hub.ErrUnreachable
	run(t, m, installHat(library))
	if content, _ := os.ReadFile(broken); string(content) != "cut off" || len(trash.trashed) != 0 {
		t.Fatalf("the old file is gone before there is a new one: %v", trash.trashed)
	}

	source.Failure = nil
	if status := run(t, m, installHat(library)); status.Finished != 1 {
		t.Fatalf("%+v", status)
	}
	if content, _ := os.ReadFile(broken); len(content) != len(source.Content) || len(trash.trashed) != 1 {
		t.Errorf("%d bytes at the old place, trashed %v", len(content), trash.trashed)
	}
}
