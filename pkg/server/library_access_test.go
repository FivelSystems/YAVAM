package server

import (
	"archive/zip"
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"yavam/pkg/manager"
	"yavam/pkg/models"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/config"
)

// twoDevicesAuth signs in two devices with sessions of their own.
type twoDevicesAuth struct{ MockAuthService }

func (a *twoDevicesAuth) ValidateToken(token string) (*auth.User, error) {
	if token == "phone" || token == "tablet" {
		return &auth.User{ID: token, Username: "admin", DeviceName: token}, nil
	}
	return nil, auth.ErrInvalidToken
}

func (a *twoDevicesAuth) CheckToken(token string) (*auth.User, error) { return a.ValidateToken(token) }

type accessFixture struct {
	t       *testing.T
	server  *Server
	manager *manager.Manager
	config  *config.Config
}

func newAccessFixture(t *testing.T, libraries ...string) *accessFixture {
	t.Helper()
	t.Setenv("YAVAM_DATA_DIR", t.TempDir())
	cfg := &config.Config{Libraries: libraries}
	mgr := manager.NewManager(nil, nil, &MockConfigService{config: cfg})
	t.Cleanup(func() { mgr.Close() })
	s := NewServer(context.Background(), mgr, &twoDevicesAuth{}, mockAssets, "1.0.0", func() {})
	if err := s.Start("127.0.0.1", "0", nil); err != nil {
		t.Fatalf("Start() failed: %v", err)
	}
	t.Cleanup(func() { s.Stop() })
	return &accessFixture{t: t, server: s, manager: mgr, config: cfg}
}

func (f *accessFixture) change(path string, edit func(library *models.Library)) {
	f.t.Helper()
	library, found := f.manager.LibraryAt(path)
	if !found {
		f.t.Fatalf("no library at %s", path)
	}
	edit(&library)
	if err := f.manager.UpdateLibrary(library); err != nil {
		f.t.Fatal(err)
	}
}

func (f *accessFixture) call(device, method, route string, body interface{}) (int, string) {
	f.t.Helper()
	encoded := ""
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			f.t.Fatal(err)
		}
		encoded = string(raw)
	}
	headers := map[string]string{}
	if device != "" {
		headers["Authorization"] = "Bearer " + device
	}
	w := do(f.server, method, route, encoded, remotePeer, headers)
	return w.Code, w.Body.String()
}

func (f *accessFixture) unlock(device, path, password string) int {
	code, _ := f.call(device, http.MethodPost, "/api/library/unlock", map[string]string{"path": path, "password": password})
	return code
}

type routeCase struct {
	name, method, route string
	body                interface{}
}

func routesOf(libraryDir, file string) map[permission][]routeCase {
	quotedLibrary, quotedFile := url.QueryEscape(libraryDir), url.QueryEscape(file)
	return map[permission][]routeCase{
		viewPackages: {
			{"list", http.MethodGet, "/api/library/packages?path=" + quotedLibrary, nil},
			{"cover", http.MethodGet, "/api/thumbnail?filePath=" + quotedFile, nil},
			{"contents", http.MethodPost, "/api/contents", map[string]string{"filePath": file}},
			{"disk space", http.MethodGet, "/api/disk-space?path=" + quotedLibrary, nil},
			{"collisions", http.MethodPost, "/api/scan/collisions", map[string]interface{}{"files": []string{"a.var"}, "path": libraryDir}},
			{"count", http.MethodPost, "/api/library/summaries", map[string]interface{}{"libraries": []string{libraryDir}}},
		},
		downloadPackages: {
			{"file", http.MethodGet, "/files/?path=" + quotedFile, nil},
		},
		changePackages: {
			{"scan", http.MethodGet, "/api/packages?path=" + quotedLibrary, nil},
			{"toggle", http.MethodPost, "/api/toggle", map[string]interface{}{"filePath": file, "enable": false, "libraryPath": libraryDir}},
			{"delete", http.MethodPost, "/api/delete", map[string]string{"filePath": file, "libraryPath": libraryDir}},
			{"cleanup", http.MethodPost, "/api/cleanup/find", map[string]string{"library": libraryDir}},
			{"install", http.MethodPost, "/api/install", map[string]interface{}{"filePaths": []string{file}, "destLib": libraryDir}},
		},
	}
}

func TestHiddenLibraryIsOutOfReachOnEveryRoute(t *testing.T) {
	libraryDir := t.TempDir()
	file := filepath.Join(libraryDir, "A.One.1.var")
	writeTestFile(t, file, "package")
	f := newAccessFixture(t, libraryDir)
	f.change(libraryDir, func(library *models.Library) { library.IsVisible = false })

	for _, routes := range routesOf(libraryDir, file) {
		for _, route := range routes {
			if code, _ := f.call("phone", route.method, route.route, route.body); code != http.StatusForbidden {
				t.Errorf("%s: got %d, want 403", route.name, code)
			}
		}
	}
	if code := f.unlock("phone", libraryDir, "main-password"); code != http.StatusForbidden {
		t.Errorf("unlock: got %d, want 403", code)
	}
	if !fileExists(file) {
		t.Fatal("a refused request changed the library")
	}
	if _, body := f.call("phone", http.MethodGet, "/api/config", nil); strings.Contains(body, filepath.Base(libraryDir)) {
		t.Errorf("the list of libraries names a hidden one: %s", body)
	}
}

func TestLockedLibraryShowsOnlyItsNameUntilItIsOpened(t *testing.T) {
	libraryDir := t.TempDir()
	file := filepath.Join(libraryDir, "A.One.1.var")
	writeTestFile(t, file, "package")
	f := newAccessFixture(t, libraryDir)
	f.change(libraryDir, func(library *models.Library) { library.IsLocked, library.Label = true, "Private" })
	if err := f.manager.SetLibraryPassword(libraryDir, "own-password"); err != nil {
		t.Fatal(err)
	}

	for wanted, routes := range routesOf(libraryDir, file) {
		for _, route := range routes {
			code, body := f.call("phone", route.method, route.route, route.body)
			if route.name == "count" {
				if code != http.StatusOK || strings.TrimSpace(body) != "{}" {
					t.Errorf("count of a locked library: %d %s", code, body)
				}
				continue
			}
			if code != http.StatusLocked {
				t.Errorf("%s (permission %d): got %d, want 423", route.name, wanted, code)
			}
		}
	}

	var config struct {
		LibrarySettings []deviceLibrary `json:"librarySettings"`
	}
	_, body := f.call("phone", http.MethodGet, "/api/config", nil)
	if err := json.Unmarshal([]byte(body), &config); err != nil {
		t.Fatal(err)
	}
	shown := config.LibrarySettings[0]
	if shown.Label != "Private" || shown.IsOpen || shown.CanDownload || shown.LastScannedAt != 0 {
		t.Fatalf("a locked library tells more than its name: %+v", shown)
	}

	if code := f.unlock("phone", libraryDir, "main-password"); code != http.StatusForbidden {
		t.Fatalf("the main password must not open a library with its own: got %d", code)
	}
}

func TestOpeningALibraryCountsForOneDeviceAndUntilItIsLockedAgain(t *testing.T) {
	libraryDir := t.TempDir()
	f := newAccessFixture(t, libraryDir)
	f.change(libraryDir, func(library *models.Library) { library.IsLocked = true })
	if err := f.manager.SetLibraryPassword(libraryDir, "own-password"); err != nil {
		t.Fatal(err)
	}
	list := "/api/library/packages?path=" + url.QueryEscape(libraryDir)

	if code := f.unlock("phone", libraryDir, "own-password"); code != http.StatusOK {
		t.Fatalf("right password: got %d", code)
	}
	if code, _ := f.call("phone", http.MethodGet, list, nil); code != http.StatusOK {
		t.Fatalf("opened library: got %d", code)
	}
	if code, _ := f.call("tablet", http.MethodGet, list, nil); code != http.StatusLocked {
		t.Fatalf("another device: got %d, want 423", code)
	}

	f.server.LockLibraryAgain(libraryDir)
	if code, _ := f.call("phone", http.MethodGet, list, nil); code != http.StatusLocked {
		t.Fatalf("after locking again: got %d, want 423", code)
	}
}

func TestLibraryWithoutItsOwnPasswordOpensWithAPairingCode(t *testing.T) {
	libraryDir := t.TempDir()
	f := newAccessFixture(t, libraryDir)
	f.change(libraryDir, func(library *models.Library) { library.IsLocked = true })

	if code := f.unlock("phone", libraryDir, "ABCD-EFGH"); code != http.StatusOK {
		t.Fatalf("pairing code: got %d", code)
	}
}

func TestMainPasswordOpensALibraryOnlyWhereItCanSignIn(t *testing.T) {
	libraryDir := t.TempDir()
	f := newAccessFixture(t, libraryDir)
	f.change(libraryDir, func(library *models.Library) { library.IsLocked = true })

	if code := f.unlock("phone", libraryDir, "main-password"); code != http.StatusForbidden {
		t.Fatalf("main password from another device: got %d, want 403", code)
	}

	f.config.AllowRemotePasswordLogin = true
	if code := f.unlock("phone", libraryDir, "main-password"); code != http.StatusTooManyRequests {
		t.Fatalf("right after a wrong one: got %d, want 429", code)
	}
}

func TestEachPermissionIsCheckedOnItsOwn(t *testing.T) {
	libraryDir := t.TempDir()
	file := filepath.Join(libraryDir, "A.One.1.var")
	writeTestFile(t, file, "package")
	f := newAccessFixture(t, libraryDir)
	routes := routesOf(libraryDir, file)

	f.change(libraryDir, func(library *models.Library) { library.CanEdit, library.CanDownload = false, false })
	for _, wanted := range []permission{downloadPackages, changePackages} {
		for _, route := range routes[wanted] {
			code, body := f.call("phone", route.method, route.route, route.body)
			if code != http.StatusForbidden || !strings.Contains(body, codeNotPermitted) {
				t.Errorf("%s without permission: got %d %s", route.name, code, body)
			}
		}
	}
	if code, _ := f.call("phone", http.MethodGet, routes[viewPackages][0].route, nil); code != http.StatusOK {
		t.Errorf("looking must still work: got %d", code)
	}

	f.change(libraryDir, func(library *models.Library) { library.CanDownload = true })
	if code, _ := f.call("phone", http.MethodGet, routes[downloadPackages][0].route, nil); code != http.StatusOK {
		t.Errorf("download: got %d", code)
	}
}

func TestOnlyPackageFilesCanBeDownloaded(t *testing.T) {
	libraryDir := t.TempDir()
	note := filepath.Join(libraryDir, "notes.txt")
	writeTestFile(t, note, "private")
	f := newAccessFixture(t, libraryDir)

	if code, body := f.call("phone", http.MethodGet, "/files/?path="+url.QueryEscape(note), nil); code != http.StatusForbidden || strings.Contains(body, "private") {
		t.Fatalf("got %d %q", code, body)
	}
}

func TestScanLeavesOutANestedLibraryThatIsClosed(t *testing.T) {
	outer := t.TempDir()
	inner := filepath.Join(outer, "private")
	if err := os.Mkdir(inner, 0o755); err != nil {
		t.Fatal(err)
	}
	writeTestFile(t, filepath.Join(outer, "A.Open.1.var"), "x")
	writeTestFile(t, filepath.Join(inner, "B.Secret.1.var"), "x")
	f := newAccessFixture(t, outer, inner)
	f.change(inner, func(library *models.Library) { library.IsVisible = false })

	phone, tablet := make(chan string, 256), make(chan string, 256)
	f.server.clientsMu.Lock()
	f.server.clients[phone] = &auth.User{ID: "phone"}
	f.server.clients[tablet] = &auth.User{ID: "tablet"}
	f.server.clientsMu.Unlock()

	code, body := f.call("phone", http.MethodGet, "/api/packages?path="+url.QueryEscape(outer), nil)
	if code != http.StatusOK {
		t.Fatalf("scan: got %d", code)
	}
	_, listed := f.call("phone", http.MethodGet, "/api/library/packages?path="+url.QueryEscape(outer), nil)

	events := ""
	for len(phone) > 0 {
		events += <-phone
	}
	for source, text := range map[string]string{"scan answer": body, "list": listed, "events": events} {
		if !strings.Contains(text, "A.Open.1.var") {
			t.Errorf("%s misses the package that is open to everyone: %s", source, text)
		}
		if strings.Contains(strings.ToLower(text), "secret") {
			t.Errorf("%s names a package of a hidden library: %s", source, text)
		}
	}
	others := ""
	for _, message := range drainMessages(t, tablet) {
		if message.Event != scanNewsEvent {
			t.Errorf("another device received %s of a scan it did not start", message.Event)
		}
		others = string(message.Data.Payload)
	}
	if !strings.Contains(others, `"isOver":true`) {
		t.Errorf("another device should learn when the scan is over: %s", others)
	}
	if strings.Contains(events, scanNewsEvent) {
		t.Error("the device that asked hears about its scan twice")
	}
}

func TestPackagesDoNotNameDependentsInAHiddenLibrary(t *testing.T) {
	shared, hidden := t.TempDir(), t.TempDir()
	writePackage(t, filepath.Join(shared, "A.Skin.1.var"), `{"creatorName":"A","packageName":"Skin"}`)
	writePackage(t, filepath.Join(hidden, "B.Secret.1.var"), `{"creatorName":"B","packageName":"Secret","dependencies":{"A.Skin.latest":{}}}`)
	f := newAccessFixture(t, shared, hidden)
	for _, library := range []string{hidden, shared} {
		if code, _ := f.call("phone", http.MethodGet, "/api/packages?path="+url.QueryEscape(library), nil); code != http.StatusOK {
			t.Fatalf("scan: got %d", code)
		}
	}
	list := "/api/library/packages?path=" + url.QueryEscape(shared)

	if _, body := f.call("phone", http.MethodGet, list, nil); !strings.Contains(body, "b.secret") {
		t.Fatalf("the dependent should be named while its library is visible: %s", body)
	}
	f.change(hidden, func(library *models.Library) { library.IsVisible = false })
	if _, body := f.call("phone", http.MethodGet, list, nil); strings.Contains(body, "b.secret") {
		t.Fatalf("names a package of a hidden library: %s", body)
	}
}

func TestGuestsSeeOpenLibrariesAndCanOnlyLook(t *testing.T) {
	open, locked := t.TempDir(), t.TempDir()
	f := newAccessFixture(t, open, locked)
	f.config.PublicAccess = true
	f.change(locked, func(library *models.Library) { library.IsLocked = true })

	_, body := f.call("", http.MethodGet, "/api/config", nil)
	if strings.Contains(body, filepath.Base(filepath.Dir(locked))+`\\`+filepath.Base(locked)) {
		t.Errorf("a guest learns about a locked library: %s", body)
	}
	if strings.Contains(body, `"canEdit":true`) || strings.Contains(body, `"canDownload":true`) {
		t.Errorf("a guest is offered changes: %s", body)
	}
	if code, _ := f.call("", http.MethodGet, "/api/library/packages?path="+url.QueryEscape(open), nil); code != http.StatusOK {
		t.Errorf("guest list: got %d", code)
	}
	if code, _ := f.call("", http.MethodGet, "/api/packages?path="+url.QueryEscape(open), nil); code != http.StatusUnauthorized {
		t.Errorf("guest scan: got %d, want 401", code)
	}
}

// writePackage creates a readable package with the given meta.json.
func writePackage(t *testing.T, path, meta string) {
	t.Helper()
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	archive := zip.NewWriter(file)
	entry, err := archive.Create("meta.json")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := entry.Write([]byte(meta)); err != nil {
		t.Fatal(err)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
}
