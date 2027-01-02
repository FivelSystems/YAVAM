package server

import (
	"fmt"
	"strings"
	"testing"

	"yavam/pkg/models"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/library"
)

func TestOtherDevicesLearnAboutAScan(t *testing.T) {
	shared, hidden := t.TempDir(), t.TempDir()
	f := newAccessFixture(t, shared, hidden)
	f.change(hidden, func(library *models.Library) { library.IsVisible = false })
	phone := make(chan string, 1000)
	f.server.clientsMu.Lock()
	f.server.clients[phone] = &auth.User{ID: "phone"}
	f.server.clientsMu.Unlock()

	for _, path := range []string{hidden, shared} {
		report, end := f.server.AnnounceScan(path, nil)
		for i := range 5000 {
			report(library.ScanStageProgress{Stage: library.StageScanning, Current: i, Total: 5000})
		}
		end(true)
	}

	messages := drainMessages(t, phone)
	if len(messages) != 101 {
		t.Errorf("one message for each percent and one for the end are enough, got %d", len(messages))
	}
	for _, message := range messages {
		if message.Data.LibraryPath != shared || strings.Contains(string(message.Data.Payload), "5000") {
			t.Fatalf("%+v", message)
		}
	}
}

func TestAWindowThatLostEventsIsToldOnce(t *testing.T) {
	s, _ := startEventTestServer(t, t.TempDir())
	slow := make(chan string, 2)
	s.clientsMu.Lock()
	s.clients[slow] = &auth.User{ID: "slow"}
	s.clientsMu.Unlock()

	for i := range 3 {
		s.Broadcast("test", fmt.Sprint(i))
	}
	<-slow
	if s.hasCaughtUp(slow) {
		t.Error("one more event waits")
	}
	<-slow
	if !s.hasCaughtUp(slow) || s.hasCaughtUp(slow) {
		t.Error("it should be told exactly once")
	}
}
