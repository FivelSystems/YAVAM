package server

import (
	"net/http"
	"path/filepath"
	"testing"
	"time"

	"yavam/pkg/services/activity"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/config"
)

func TestActivityNamesWhoTriedToGetIn(t *testing.T) {
	authService := &scriptedAuth{MockAuthService: MockAuthService{validToken: "t"}, passwordSet: true, redeemToken: "t"}
	s, _ := startAuthServer(t, authService, &config.Config{AllowRemotePasswordLogin: true})
	s.Activity = activity.Open(filepath.Join(t.TempDir(), "activity.json"), time.Now, nil)
	pairBody := `{"code":"ABCD-2345","deviceName":"Tablet"}`

	do(s, http.MethodPost, "/api/auth/pair", pairBody, remotePeer, nil)
	authService.redeemErr = auth.ErrInvalidPairingCode
	do(s, http.MethodPost, "/api/auth/pair", pairBody, remotePeer, nil)
	do(s, http.MethodGet, "/", "", remotePeer, map[string]string{"Host": "evil.example.com"})

	want := []activity.Entry{
		{Kind: activity.Refused},
		{Kind: activity.WrongCode, Device: "Tablet"},
		{Kind: activity.Paired, Device: "Tablet"},
	}
	got := s.Activity.Entries()
	if len(got) != len(want) {
		t.Fatalf("got %+v", got)
	}
	for index, entry := range got {
		if entry.Kind != want[index].Kind || entry.Device != want[index].Device || entry.Address != "192.0.2.10" {
			t.Errorf("entry %d is %+v, want %+v", index, entry, want[index])
		}
	}
}

func TestActivityNamesTheDeviceBehindAPackageChange(t *testing.T) {
	s, _ := startAuthServer(t, &MockAuthService{validToken: "t"}, &config.Config{})
	s.Activity = activity.Open(filepath.Join(t.TempDir(), "activity.json"), time.Now, nil)
	request, _ := http.NewRequest(http.MethodPost, "/api/toggle", nil)
	request.RemoteAddr = remotePeer

	s.recordPackage(withDeviceName(request, &auth.User{DeviceName: "Tablet"}), activity.Disabled, filepath.Join("library", "A.B.1.var.disabled"))

	entry := s.Activity.Entries()[0]
	if entry.Device != "Tablet" || entry.Package != "A.B.1" {
		t.Errorf("unexpected entry: %+v", entry)
	}
}
