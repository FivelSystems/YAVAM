package main

import (
	"yavam/pkg/services/activity"
	"yavam/pkg/services/auth"
)

// ListSessions returns all active sessions
func (a *App) ListSessions() ([]auth.User, error) {
	if a.auth == nil {
		return nil, nil
	}
	return a.auth.ListSessions()
}

// RevokeSession removes a session by ID
func (a *App) RevokeSession(id string) error {
	if a.auth == nil {
		return nil
	}
	sessions, _ := a.auth.ListSessions()
	if err := a.auth.RevokeSession(id); err != nil {
		return err
	}
	if a.server != nil {
		a.server.SessionEnded(id)
	}
	for _, session := range sessions {
		if session.ID == id {
			a.activity.Record(activity.Entry{Kind: activity.Disconnected, Device: session.DeviceName})
		}
	}
	return nil
}

// GetServerActivity returns what other devices did, newest first.
func (a *App) GetServerActivity() []activity.Entry {
	return a.activity.Entries()
}
