package server

import (
	"sync"

	"yavam/pkg/services/config"
)

// refusedName remembers the last name a device used in vain, so the person at
// the desktop can allow it without typing it.
type refusedName struct {
	mu   sync.Mutex
	name string
}

func (r *refusedName) remember(host string) {
	name, err := config.ParseHostName(hostNameOf(host))
	if err != nil {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.name = name
}

func (r *refusedName) last() string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.name
}

// RefusedName returns the last name a device was refused for, or "" once that name is allowed.
func (s *Server) RefusedName() string {
	name := s.refusedName.last()
	if name == "" || s.hostAllowed(name) {
		return ""
	}
	return name
}
