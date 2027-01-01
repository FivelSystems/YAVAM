package server

import (
	"net/http"
	"path/filepath"
	"testing"
)

func TestAPI_CleanupRefusesPathsOutsideTheLibraryAndStaleSuggestions(t *testing.T) {
	libraryDir, outsideDir := newLibraryAndOutsideDirs(t)
	s := startUploadTestServer(t, libraryDir)
	inside := filepath.Join(libraryDir, "A.B.1.var")
	differs := filepath.Join(libraryDir, "A.B.1.var.disabled")
	outside := filepath.Join(outsideDir, "A.B.1.var")
	writeTestFile(t, inside, "one")
	writeTestFile(t, differs, "two")
	writeTestFile(t, outside, "one")

	cleanup := func(path, keeper string) int {
		return postJSON(t, s, "/api/cleanup", map[string]interface{}{
			"libraryPath": libraryDir,
			"item":        map[string]interface{}{"filePath": path, "kind": "duplicate", "size": 3, "keeperPath": keeper},
		})
	}
	if code := cleanup(outside, inside); code != http.StatusForbidden {
		t.Errorf("file outside the library: expected 403, got %d", code)
	}
	if code := cleanup(inside, differs); code != http.StatusConflict {
		t.Errorf("copies that differ: expected 409, got %d", code)
	}
	for _, path := range []string{inside, differs, outside} {
		if !fileExists(path) {
			t.Errorf("%s must not be deleted", path)
		}
	}
}
