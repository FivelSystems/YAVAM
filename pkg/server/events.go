package server

import (
	"encoding/json"
	"fmt"

	"yavam/pkg/models"
	"yavam/pkg/services/auth"
)

const eventBufferSize = 1000

// missedEventsMessage tells a window to ask again for everything it follows.
const missedEventsMessage = "data: {\"event\":\"events:missed\",\"data\":null}\n\n"

// Broadcast sends an event to every connected device. Use it only for events
// that say nothing about a library: what those hold is not for everyone.
func (s *Server) Broadcast(eventType string, data interface{}) {
	s.sendEvent(eventType, data, func(*auth.User) bool { return true })
}

// SendToSession sends an event only to the windows signed in with this session.
func (s *Server) SendToSession(sessionID, eventType string, data interface{}) {
	s.sendEvent(eventType, data, func(user *auth.User) bool { return user.ID == sessionID })
}

// sendScanEvent wraps data in the shared models.ScanEvent envelope, so windows
// can ignore events for a library they are not showing.
func (s *Server) sendScanEvent(user *auth.User, libraryPath, eventType string, data interface{}) {
	if user == nil {
		return
	}
	s.SendToSession(user.ID, eventType, models.ScanEvent{LibraryPath: libraryPath, Payload: data})
}

// LibraryContentChanged tells the devices that may see a library to read it again.
func (s *Server) LibraryContentChanged(libraryPath string) {
	library, found := s.manager.LibraryAt(libraryPath)
	if !found {
		return
	}
	s.sendEvent("library:changed", models.ScanEvent{LibraryPath: library.Path}, func(user *auth.User) bool {
		return s.refusalFor(user, library, viewPackages) == nil
	})
}

func (s *Server) sendEvent(eventType string, data interface{}, isMeantFor func(user *auth.User) bool) {
	s.clientsMu.Lock()
	defer s.clientsMu.Unlock()
	if len(s.clients) == 0 {
		return
	}

	event, err := json.Marshal(map[string]interface{}{"event": eventType, "data": data})
	if err != nil {
		s.log(fmt.Sprintf("Could not encode event %s: %v", eventType, err))
		return
	}
	message := fmt.Sprintf("data: %s\n\n", event)
	for client, user := range s.clients {
		if !isMeantFor(user) {
			continue
		}
		select {
		case client <- message:
		default:
			// A window that does not keep up loses events instead of blocking everyone.
			s.behind[client] = true
		}
	}
}

// hasCaughtUp is true once after a window lost events and then read all that waited.
func (s *Server) hasCaughtUp(client chan string) bool {
	s.clientsMu.Lock()
	defer s.clientsMu.Unlock()
	if len(client) > 0 || !s.behind[client] {
		return false
	}
	delete(s.behind, client)
	return true
}
