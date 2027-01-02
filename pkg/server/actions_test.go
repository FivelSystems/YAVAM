package server

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http"
	"net/url"
	"path/filepath"
	"testing"
	"time"

	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/jobs"
)

func (f *accessFixture) scan(library string) {
	f.t.Helper()
	if code, _ := f.call("phone", http.MethodGet, "/api/packages?path="+url.QueryEscape(library), nil); code != http.StatusOK {
		f.t.Fatalf("scan: got %d", code)
	}
}

func newActionFixture(t *testing.T) (f *accessFixture, library, file string) {
	t.Helper()
	library = t.TempDir()
	file = filepath.Join(library, "A.Look.1.var")
	writePackage(t, file, `{"creatorName":"A","packageName":"Look"}`)
	writePackage(t, filepath.Join(library, "A.Hat.1.var"), `{"creatorName":"A","packageName":"Hat"}`)
	f = newAccessFixture(t, library)
	f.scan(library)
	return f, library, file
}

func disabling(library, file string) actionRequest {
	return actionRequest{Request: actions.Request{Mode: actions.Disable, Paths: []string{file}, Targets: []string{library}}, Confirmed: []string{file}}
}

func TestActionRunsForTheDeviceAndOnlyItSeesTheJob(t *testing.T) {
	f, library, file := newActionFixture(t)
	code, body := f.call("phone", http.MethodPost, "/api/actions/start", disabling(library, file))
	if code != http.StatusOK {
		t.Fatalf("start: %d %s", code, body)
	}
	deadline := time.Now().Add(5 * time.Second)
	for !fileExists(file + ".disabled") {
		if time.Now().After(deadline) {
			t.Fatal("the package was not disabled")
		}
		time.Sleep(time.Millisecond)
	}
	var mine, others []jobs.Status
	_, body = f.call("phone", http.MethodGet, "/api/jobs", nil)
	if err := json.Unmarshal([]byte(body), &mine); err != nil {
		t.Fatal(err)
	}
	_, body = f.call("tablet", http.MethodGet, "/api/jobs", nil)
	if err := json.Unmarshal([]byte(body), &others); err != nil {
		t.Fatal(err)
	}
	if len(mine) != 1 || len(others) != 0 {
		t.Errorf("mine %v, others %v", mine, others)
	}
	if code, _ := f.call("tablet", http.MethodPost, "/api/jobs", map[string]string{"id": mine[0].ID, "action": "stop"}); code != http.StatusNotFound {
		t.Errorf("another device's job: got %d", code)
	}
}

func TestActionsRespectTheLibrary(t *testing.T) {
	f, library, file := newActionFixture(t)
	for name, edit := range map[string]func(*models.Library){
		"no changes": func(l *models.Library) { l.CanEdit = false },
		"locked":     func(l *models.Library) { l.CanEdit, l.IsLocked = true, true },
		"hidden":     func(l *models.Library) { l.IsLocked, l.IsVisible = false, false },
	} {
		f.change(library, edit)
		if code, body := f.call("phone", http.MethodPost, "/api/actions/start", disabling(library, file)); code != http.StatusConflict {
			t.Errorf("%s: got %d %s", name, code, body)
		}
	}
	if !fileExists(file) {
		t.Fatal("the package was changed")
	}
	f.config.PublicAccess = true
	for _, route := range []string{"/api/actions/plan", "/api/actions/start", "/api/actions/download"} {
		if code, _ := f.call("", http.MethodPost, route, disabling(library, file)); code != http.StatusUnauthorized {
			t.Errorf("guest at %s: got %d", route, code)
		}
	}
}

func TestDownloadLinkWorksOnceAndOnlyWithinTheRules(t *testing.T) {
	f, library, file := newActionFixture(t)
	hat := filepath.Join(library, "A.Hat.1.var")
	both := actionRequest{Request: actions.Request{Paths: []string{file, hat}}, Confirmed: []string{file, hat}}

	if code, _ := f.call("phone", http.MethodPost, "/api/actions/download", both); code != http.StatusForbidden {
		t.Fatalf("two packages from a library that gives one at a time: got %d", code)
	}
	f.change(library, func(l *models.Library) { l.CanDownloadMany = true })
	code, body := f.call("phone", http.MethodPost, "/api/actions/download", both)
	if code != http.StatusOK {
		t.Fatalf("prepare: %d %s", code, body)
	}
	var link struct{ URL string }
	if err := json.Unmarshal([]byte(body), &link); err != nil {
		t.Fatal(err)
	}
	code, content := f.call("", http.MethodGet, link.URL, nil)
	archive, err := zip.NewReader(bytes.NewReader([]byte(content)), int64(len(content)))
	if code != http.StatusOK || err != nil || len(archive.File) != 2 {
		t.Fatalf("download: %d %v", code, err)
	}
	if code, _ := f.call("", http.MethodGet, link.URL, nil); code != http.StatusGone {
		t.Errorf("the link worked twice: %d", code)
	}
}
