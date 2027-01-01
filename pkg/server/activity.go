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

type deviceNameContextKey struct{}

func withDeviceName(r *http.Request, user *auth.User) *http.Request {
	if user == nil {
		return r
	}
	return r.WithContext(context.WithValue(r.Context(), deviceNameContextKey{}, user.DeviceName))
}

func (s *Server) recordDevice(r *http.Request, kind activity.Kind, deviceName string) {
	s.Activity.Record(activity.Entry{Kind: kind, Device: deviceName, Address: remoteIP(r)})
}

// recordPackage notes what the signed-in device behind r did to a package.
func (s *Server) recordPackage(r *http.Request, kind activity.Kind, filePath string) {
	deviceName, _ := r.Context().Value(deviceNameContextKey{}).(string)
	name := strings.TrimSuffix(strings.TrimSuffix(filepath.Base(filePath), ".disabled"), ".var")
	s.Activity.Record(activity.Entry{Kind: kind, Device: deviceName, Address: remoteIP(r), Package: name})
}

func remoteIP(r *http.Request) string {
	if ip, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return ip
	}
	return r.RemoteAddr
}
