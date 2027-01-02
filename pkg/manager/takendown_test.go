package manager

import (
	"path/filepath"
	"testing"

	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/takendown"
)

func takenDownFor(t *testing.T, m *Manager, viewer Viewer) TakenDown {
	t.Helper()
	answer, err := m.TakenDownFor(viewer)
	if err != nil {
		t.Fatal(err)
	}
	return answer
}

func TestTakenDownPackagesAreNamedOnlyToThoseWhoSeeThem(t *testing.T) {
	m, library, source := onlineLibrary(t)
	source.TakenDown = []string{"A.Look.1"}
	changed := make(chan struct{}, 8)
	m.OnTakenDownChanged = func() { changed <- struct{}{} }
	m.takenDown = takendown.NewService(source, m.db, m.takenDownChanged)
	t.Cleanup(m.takenDown.Close)
	second := t.TempDir()
	if err := m.AddLibrary(second); err != nil {
		t.Fatal(err)
	}

	if answer := takenDownFor(t, m, m.HostViewer()); answer.Gap != takendown.Off || len(source.Asked) != 0 {
		t.Errorf("before going online: %+v, asked %v", answer, source.Asked)
	}
	if err := m.SetOnline(true); err != nil {
		t.Fatal(err)
	}
	if answer := takenDownFor(t, m, m.HostViewer()); answer.Gap != takendown.Checking {
		t.Errorf("at first: %+v", answer)
	}
	<-changed
	if answer := takenDownFor(t, m, m.HostViewer()); answer.Gap != takendown.NoGap || answer.Packages["a.look.1"].Source == "" {
		t.Errorf("host: %+v", answer)
	}
	device := Viewer{Libraries: []models.Library{{Path: second}}}
	if answer := takenDownFor(t, m, device); len(answer.Packages) != 0 {
		t.Errorf("a device that cannot open the library: %+v", answer)
	}

	request := actions.Request{Mode: actions.Delete, Paths: []string{filepath.Join(library, "A.Look.1.var")}, Targets: []string{library}}
	plan, err := m.PlanAction(m.HostViewer(), request)
	if err != nil {
		t.Fatal(err)
	}
	if lost := plan.Removal.TakenDown; len(lost) != 1 || len(lost[0].StaysIn) != 0 || plan.Removal.IsPartial || plan.Removal.IsOnlineUnknown {
		t.Errorf("plan: %+v", plan.Removal)
	}
	editor := Viewer{Libraries: []models.Library{{Path: library, CanEdit: true}}}
	if plan, err = m.PlanAction(editor, request); err != nil || !plan.Removal.IsPartial {
		t.Errorf("a device that cannot open every library: %+v, %v", plan, err)
	}

	if err := m.SetOnline(false); err != nil {
		t.Fatal(err)
	}
	if answer := takenDownFor(t, m, m.HostViewer()); answer.Gap != takendown.Off || len(answer.Packages) != 0 {
		t.Errorf("turned off: %+v", answer)
	}
	if plan, err = m.PlanAction(m.HostViewer(), request); err != nil || !plan.Removal.IsOnlineUnknown || len(plan.Removal.TakenDown) != 0 {
		t.Errorf("a plan while it is off: %+v, %v", plan, err)
	}
}
