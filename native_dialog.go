package main

import (
	"sync"

	"yavam/pkg/filedialog"
)

var zipFiles = &filedialog.Filter{Name: "ZIP files (*.zip)", Pattern: "*.zip"}

// nativeDialogGate lets one native file dialog be open at a time: opening a
// second one while the first is showing terminates the process.
type nativeDialogGate struct {
	mu sync.Mutex
}

// open shows a dialog and returns the chosen path. While another dialog is
// open it returns "", the same result as cancelling.
func (g *nativeDialogGate) open(show func() (string, error)) (string, error) {
	if !g.mu.TryLock() {
		return "", nil
	}
	defer g.mu.Unlock()
	return show()
}
