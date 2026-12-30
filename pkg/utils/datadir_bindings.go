//go:build bindings

package utils

import (
	"os"
	"path/filepath"
)

// defaultDataDir applies to the helper that every Wails build runs to generate the
// TypeScript bindings. It executes main(), so it would otherwise open and migrate
// the real user's database.
func defaultDataDir() string {
	return filepath.Join(os.TempDir(), "yavam-bindings")
}
