package server

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"yavam/pkg/manager"
	"yavam/pkg/services/auth"
)

type sseMessage struct {
	Event string `json:"event"`
	Data  struct {
		LibraryPath string          `json:"libraryPath"`
		Payload     json.RawMessage `json:"payload"`
	} `json:"data"`
}

func startEventTestServer(t *testing.T, libraryDir string) (*Server, chan string) {
	t.Helper()
	mgr := manager.NewManager(nil, nil, &TestServerConfigService{libraries: []string{libraryDir}})
	s := NewServer(context.Background(), mgr, &MockAuthService{validToken: "valid"}, mockAssets, "1.0.0", func() {})
	if err := s.Start("127.0.0.1", "0", []string{libraryDir}); err != nil {
		t.Fatalf("Start() failed: %v", err)
	}
	t.Cleanup(func() { s.Stop() })

	client := make(chan string, 256)
	s.clientsMu.Lock()
	s.clients[client] = &auth.User{}
	s.clientsMu.Unlock()
	return s, client
}

func drainMessages(t *testing.T, client chan string) []sseMessage {
	t.Helper()
	var messages []sseMessage
	for {
		select {
		case raw := <-client:
			var message sseMessage
			body := strings.TrimSuffix(strings.TrimPrefix(raw, "data: "), "\n\n")
			if err := json.Unmarshal([]byte(body), &message); err != nil {
				t.Fatalf("unparseable SSE message %q: %v", raw, err)
			}
			messages = append(messages, message)
		default:
			return messages
		}
	}
}

func TestScanEventsWrapThePayloadWithTheLibraryPath(t *testing.T) {
	s, client := startEventTestServer(t, t.TempDir())

	s.sendScanEvent(&auth.User{}, "D:/Library", "scan:complete", true)

	messages := drainMessages(t, client)
	if len(messages) != 1 {
		t.Fatalf("got %d messages, want 1", len(messages))
	}
	if messages[0].Event != "scan:complete" || messages[0].Data.LibraryPath != "D:/Library" || string(messages[0].Data.Payload) != "true" {
		t.Fatalf("unexpected envelope: %+v (payload %s)", messages[0], messages[0].Data.Payload)
	}
}

func TestUpload_ProgressCarriesTheConfiguredLibraryPath(t *testing.T) {
	libraryDir := t.TempDir()
	s, client := startEventTestServer(t, libraryDir)

	if code := postUpload(t, s, libraryDir, "Creator.Name.1.var"); code != 200 {
		t.Fatalf("upload: got %d, want 200", code)
	}

	messages := drainMessages(t, client)
	if len(messages) != 1 || messages[0].Event != "scan:progress" {
		t.Fatalf("want exactly one scan:progress, got %+v", messages)
	}
	if messages[0].Data.LibraryPath != libraryDir {
		t.Fatalf("libraryPath = %q, want %q", messages[0].Data.LibraryPath, libraryDir)
	}
}

func TestAPI_ScanBroadcastsCarryTheConfiguredLibraryPath(t *testing.T) {
	libraryDir := t.TempDir()
	s, client := startEventTestServer(t, libraryDir)

	req := newTestRequest("GET", "/api/packages?path="+url.QueryEscape(strings.ToUpper(libraryDir)), nil)
	req.Header.Set("Authorization", "Bearer valid")
	w := httptest.NewRecorder()
	s.httpSrv.Handler.ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("scan: got %d, want 200. Body: %s", w.Code, w.Body.String())
	}

	messages := drainMessages(t, client)
	sawComplete := false
	for _, message := range messages {
		if message.Data.LibraryPath != libraryDir {
			t.Errorf("%s carried libraryPath %q, want the configured form %q", message.Event, message.Data.LibraryPath, libraryDir)
		}
		sawComplete = sawComplete || message.Event == "scan:complete"
	}
	if !sawComplete {
		t.Fatalf("no scan:complete among %d messages", len(messages))
	}
}
