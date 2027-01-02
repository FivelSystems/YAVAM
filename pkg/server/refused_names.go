package server

import (
	"slices"
	"sync"

	"yavam/pkg/services/config"
)

// maxRefusedNames bounds what strangers can make the server remember.
const maxRefusedNames = 6

// refusedNames remembers the last names devices used in vain, newest first, so
// the person at the desktop can allow one without typing it.
type refusedNames struct {
	mu    sync.Mutex
	names []string
}

func (r *refusedNames) remember(host string) {
	name, err := config.ParseHostName(hostNameOf(host))
	if err != nil {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	others := slices.DeleteFunc(r.names, func(known string) bool { return known == name })
	r.names = slices.Insert(others, 0, name)
	if len(r.names) > maxRefusedNames {
		r.names = r.names[:maxRefusedNames]
	}
}

func (r *refusedNames) forget(name string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.names = slices.DeleteFunc(r.names, func(known string) bool { return known == name })
}

func (r *refusedNames) all() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]string{}, r.names...)
}

// RefusedNames returns the last names devices were refused for, newest first.
func (s *Server) RefusedNames() []string {
	return s.refusedNames.all()
}

// DropRefusedName forgets a refused name, for one that was allowed.
func (s *Server) DropRefusedName(name string) {
	s.refusedNames.forget(name)
}

// IsOwnName reports whether the server answers to a name without an entry.
func (s *Server) IsOwnName(name string) bool {
	return name == localhostName || s.machineNames[name]
}
