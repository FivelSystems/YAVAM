package server

import (
	"net/http"
	"net/url"
	"path/filepath"
	"strings"
	"testing"

	"yavam/pkg/models"
)

func TestLookingOnlineIsForSignedInDevices(t *testing.T) {
	library := t.TempDir()
	file := filepath.Join(library, "A.Look.1.var")
	f := newAccessFixture(t, library)
	f.config.PublicAccess = true

	questions := map[string]interface{}{
		"/api/online/browse":     map[string]string{"library": library},
		"/api/online/count":      map[string]string{"library": library},
		"/api/online/detail":     map[string]string{"library": library, "id": "A.B.1"},
		"/api/online/free-again": map[string]string{"library": library},
		"/api/online/missing":    map[string]interface{}{"filePath": file, "isOnline": true},
	}
	for route, body := range questions {
		if code, _ := f.call("", http.MethodPost, route, body); code != http.StatusUnauthorized {
			t.Errorf("a guest got %d from %s", code, route)
		}
		if code, answer := f.call("phone", http.MethodPost, route, body); code != http.StatusConflict || !strings.Contains(answer, codeOnlineOff) {
			t.Errorf("%s while it is off: %d %s", route, code, answer)
		}
		if code, _ := f.call("phone", http.MethodGet, route, nil); code != http.StatusMethodNotAllowed {
			t.Errorf("GET %s: %d", route, code)
		}
	}

	if code, _ := f.call("", http.MethodGet, "/api/online/status", nil); code != http.StatusUnauthorized {
		t.Errorf("status for a guest: %d", code)
	}
	if code, answer := f.call("phone", http.MethodGet, "/api/online/status", nil); code != http.StatusOK || !strings.Contains(answer, "false") {
		t.Errorf("status: %d %s", code, answer)
	}
	if code, _ := f.call("phone", http.MethodPost, "/api/online/status", map[string]bool{"isOnline": true}); code != http.StatusMethodNotAllowed || f.manager.IsOnline() {
		t.Errorf("a device turned it on: %d", code)
	}
}

func TestFindMissingHidesClosedLibraries(t *testing.T) {
	library := t.TempDir()
	file := filepath.Join(library, "A.Look.1.var")
	writePackage(t, file, `{"creatorName":"A","packageName":"Look","dependencies":{"B.Skin.1":{}}}`)
	f := newAccessFixture(t, library)
	if code, _ := f.call("phone", http.MethodGet, "/api/packages?path="+url.QueryEscape(library), nil); code != http.StatusOK {
		t.Fatalf("scan: got %d", code)
	}
	ask := func() string {
		_, answer := f.call("phone", http.MethodPost, "/api/online/missing", map[string]interface{}{"filePath": file, "isOnline": false})
		return strings.ToLower(answer)
	}
	if answer := ask(); !strings.Contains(answer, "b.skin.1") {
		t.Fatalf("answer: %s", answer)
	}
	f.change(library, func(library *models.Library) { library.IsVisible = false })
	if answer := ask(); strings.Contains(answer, "b.skin") {
		t.Errorf("a hidden library was searched: %s", answer)
	}
}
