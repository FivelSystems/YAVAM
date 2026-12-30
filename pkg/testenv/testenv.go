// Package testenv prepares the environment of test binaries.
package testenv

import (
	"os"
	"testing"
)

// RunIsolated runs a package's tests with YAVAM's data folder set to a temporary
// one, and returns the exit code. Call it from TestMain in every package whose
// tests build a Manager, an App or a LibraryService.
func RunIsolated(m *testing.M) int {
	dir, err := os.MkdirTemp("", "yavam-test")
	if err != nil {
		panic(err)
	}
	defer os.RemoveAll(dir)

	if err := os.Setenv("YAVAM_DATA_DIR", dir); err != nil {
		panic(err)
	}
	return m.Run()
}
