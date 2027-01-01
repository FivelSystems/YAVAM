package auth

import (
	"path/filepath"
	"testing"
	"time"
)

func TestBackgroundChecksShowTheDeviceAsSeenWithoutExtendingItsSession(t *testing.T) {
	now := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	service, err := NewSimpleAuthServiceWithClock(filepath.Join(t.TempDir(), "auth.json"), func() time.Time { return now })
	if err != nil {
		t.Fatal(err)
	}
	token, err := service.GenerateToken()
	if err != nil {
		t.Fatal(err)
	}
	signedIn := now

	now = now.Add(time.Hour)
	if _, err := service.CheckToken(token); err != nil {
		t.Fatal(err)
	}

	sessions, _ := service.ListSessions()
	if want := now.Format(time.RFC3339); sessions[0].LastSeenAt != want {
		t.Errorf("LastSeenAt = %q, want %q", sessions[0].LastSeenAt, want)
	}
	if used := service.sessions[hashToken(token)].LastUsedAt; !used.Equal(signedIn) {
		t.Errorf("a background check moved LastUsedAt to %v", used)
	}
}
