//go:build dev && !bindings

package utils

import (
	"log"
	"os"
	"path/filepath"
)

// defaultDataDir resolves from the executable (<repo>/build/bin) rather than the
// working directory, so a dev build never falls back to the real user's data.
func defaultDataDir() string {
	executable, err := os.Executable()
	if err != nil {
		log.Fatalf("cannot locate the dev sandbox, set %s: %v", dataDirEnvVar, err)
	}
	return filepath.Join(filepath.Dir(executable), "..", "..", "devlibrary", ".appdata")
}
