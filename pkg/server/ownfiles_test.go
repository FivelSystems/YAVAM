package server

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"yavam/pkg/models"
	"yavam/pkg/services/actions"
)

func TestOtherDevicesLearnNothingAboutOwnFilesButThatTheyUseAPackage(t *testing.T) {
	game := filepath.Join(t.TempDir(), "Secretgame")
	library := filepath.Join(game, "AddonPackages")
	dress := filepath.Join(library, "A.Dress.1.var")
	scenes := filepath.Join(game, "Saves", "scene", "Secretfolder")
	for _, folder := range []string{library, scenes} {
		if err := os.MkdirAll(folder, 0o755); err != nil {
			t.Fatal(err)
		}
	}
	writePackage(t, dress, `{"creatorName":"A","packageName":"Dress"}`)
	writePackage(t, filepath.Join(library, "A.Dress.2.var"), `{"creatorName":"A","packageName":"Dress"}`)
	writeTestFile(t, filepath.Join(game, "VaM.exe"), "")
	writeTestFile(t, filepath.Join(scenes, "Secretscene.json"), `{"id":"A.Dress.1:/Custom/x.vam"}`)

	f := newAccessFixture(t, library)
	f.change(library, func(l *models.Library) { l.CanEdit = true })
	f.scan(library)

	question := map[string]string{"filePath": dress}
	deadline := time.Now().Add(10 * time.Second)
	for {
		_, body := f.call("phone", http.MethodPost, "/api/own-files/using", question)
		if strings.Contains(body, `"state":"done"`) {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("own files were not read: %s", body)
		}
		time.Sleep(10 * time.Millisecond)
	}
	if answer, err := f.manager.OwnFilesUsing(f.manager.HostViewer(), dress); err != nil || answer.Use == nil || answer.Use.Count != 1 {
		t.Fatalf("the computer itself should see the scene: %+v %v", answer, err)
	}

	deletion := actionRequest{Request: actions.Request{Mode: actions.Delete, Paths: []string{dress}, Targets: []string{library}}}
	for route, body := range map[string]any{
		"/api/own-files/using": question,
		"/api/actions/plan":    deletion,
		"/api/cleanup/find":    map[string]string{"library": library, "keep": "organised"},
	} {
		code, answer := f.call("phone", http.MethodPost, route, body)
		if code != http.StatusOK {
			t.Errorf("%s: got %d %s", route, code, answer)
		}
		for _, secret := range []string{"Secretscene", "Secretfolder", `"kind":"scene"`} {
			if strings.Contains(answer, secret) {
				t.Errorf("%s tells %s", route, secret)
			}
		}
		if route == "/api/cleanup/find" {
			if !strings.Contains(answer, `"own-files"`) {
				t.Errorf("Cleanup should keep the old version for the scene: %s", answer)
			}
			continue
		}
		if !strings.Contains(answer, `{"files":[],"count":0}`) {
			t.Errorf("%s should say that own files use it, without a number: %s", route, answer)
		}
	}

	f.change(library, func(l *models.Library) { l.IsVisible = false })
	_, body := f.call("phone", http.MethodPost, "/api/own-files/using", question)
	var hidden actions.OwnFilesAnswer
	if err := json.Unmarshal([]byte(body), &hidden); err != nil || hidden.Use != nil {
		t.Errorf("a hidden library: %s", body)
	}
}
