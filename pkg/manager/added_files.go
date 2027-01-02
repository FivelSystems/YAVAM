package manager

import (
	"sync"
	"time"
)

// addedFilesDelay is how long to wait for more files before the index and the
// interface follow. Files are added one by one, and every announcement makes
// the grid read its whole list again.
const addedFilesDelay = 500 * time.Millisecond

// addedFiles collects files that were added and not announced yet.
type addedFiles struct {
	mu      sync.Mutex
	paths   []string
	pending *time.Timer
}

// FilesAdded brings files that were written into a library to the index and to
// whoever is looking at it, together with others that follow shortly.
func (m *Manager) FilesAdded(paths []string) {
	if len(paths) == 0 {
		return
	}
	m.added.mu.Lock()
	defer m.added.mu.Unlock()
	m.added.paths = append(m.added.paths, paths...)
	if m.added.pending == nil {
		m.added.pending = time.AfterFunc(addedFilesDelay, m.announceAdded)
		return
	}
	m.added.pending.Reset(addedFilesDelay)
}

func (m *Manager) announceAdded() {
	m.added.mu.Lock()
	paths := m.added.paths
	m.added.paths = nil
	m.added.mu.Unlock()
	m.packageFilesChanged(paths)
}

// flushAdded announces what is still waiting, before the database closes.
func (m *Manager) flushAdded() {
	m.added.mu.Lock()
	if m.added.pending != nil {
		m.added.pending.Stop()
	}
	m.added.mu.Unlock()
	m.announceAdded()
}
