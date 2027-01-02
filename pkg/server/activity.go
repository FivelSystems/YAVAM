package server

import (
	"context"
	"net"
	"net/http"
	"path/filepath"
	"strings"

	"yavam/pkg/services/activity"
	"yavam/pkg/services/auth"
)

type userContextKey struct{}

func withUser(r *http.Request, user *auth.User) *http.Request {
	return r.WithContext(context.WithValue(r.Context(), userContextKey{}, user))
}

// userOf returns the signed-in session behind r, or nil for a guest.
func userOf(r *http.Request) *auth.User {
	user, _ := r.Context().Value(userContextKey{}).(*auth.User)
	return user
}

func sessionID(user *auth.User) string {
	if user == nil {
		return ""
	}
	return user.ID
}

func (s *Server) recordDevice(r *http.Request, kind activity.Kind, deviceName string) {
	s.Activity.Record(activity.Entry{Kind: kind, Device: deviceName, Address: remoteIP(r)})
}

// recordPackage notes what the signed-in device behind r did to a package.
func (s *Server) recordPackage(r *http.Request, kind activity.Kind, filePath string) {
	deviceName := ""
	if user := userOf(r); user != nil {
		deviceName = user.DeviceName
	}
	name := strings.TrimSuffix(strings.TrimSuffix(filepath.Base(filePath), ".disabled"), ".var")
	s.Activity.Record(activity.Entry{Kind: kind, Device: deviceName, Address: remoteIP(r), Package: name})
}

func remoteIP(r *http.Request) string {
	if ip, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return ip
	}
	return r.RemoteAddr
}
