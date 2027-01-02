package server

import (
	"encoding/json"
	"fmt"
	"net/http"

	"yavam/pkg/models"
	"yavam/pkg/services/activity"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/library"
	"yavam/pkg/utils"
)

const (
	maxLibraryPasswordInput = 128

	messageWrongLibraryPassword = "That password is not right"
)

// handleLibraryUnlock opens a locked library for the session that asks. A wrong
// password slows further attempts down but never signs the device out.
func (s *Server) handleLibraryUnlock(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		Path     string `json:"path"`
		Password string `json:"password"`
	}
	if !s.decodeJSONBody(w, r, &req) {
		return
	}
	user := userOf(r)
	locked, found := s.manager.LibraryAt(req.Path)
	if user == nil || !found || !locked.IsVisible {
		s.writeError(w, messageLibraryDenied, http.StatusForbidden)
		return
	}
	if locked.IsLocked && !s.opened.isOpen(user.ID, locked.Path) {
		if req.Password == "" || len(req.Password) > maxLibraryPasswordInput {
			s.writeError(w, messageWrongLibraryPassword, http.StatusForbidden)
			return
		}
		throttle := s.unlocks.of(locked.Path)
		if admitted, retryAfter := throttle.Admit(); !admitted {
			s.writeThrottled(w, retryAfter)
			return
		}
		if !s.opensLibrary(r, locked, req.Password) {
			s.log("Wrong library password")
			s.recordDevice(r, activity.WrongPassword, user.DeviceName)
			s.writeError(w, messageWrongLibraryPassword, http.StatusForbidden)
			return
		}
		throttle.Succeeded()
		s.opened.open(user.ID, locked.Path)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]bool{"success": true})
}

// opensLibrary checks password against the library's own one. Without one, a
// fresh pairing code opens it, or the main password where signing in with it is
// possible.
func (s *Server) opensLibrary(r *http.Request, locked models.Library, password string) bool {
	if locked.HasPassword {
		return s.manager.LibraryPasswordMatches(locked.Path, password)
	}
	mayUseMainPassword := isLoopbackRequest(r) || s.remotePasswordLoginAllowed()
	if mayUseMainPassword && s.auth.VerifyPassword(password) {
		return true
	}
	return s.auth.ConsumePairingCode(password)
}

// handleLibraryPackages lists a library from the index, without reading the disk.
func (s *Server) handleLibraryPackages(w http.ResponseWriter, r *http.Request) {
	path := r.URL.Query().Get("path")
	if path == "" {
		s.writeError(w, "No library path selected", http.StatusBadRequest)
		return
	}
	if !s.permits(w, r, viewPackages, path) {
		return
	}
	packages, err := s.packagesFor(userOf(r), path)
	if err != nil {
		s.log(fmt.Sprintf("Could not list packages: %s", utils.SanitizeForLog(err.Error())))
		s.writeError(w, "Could not list the packages", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(packages)
}

// packagesFor lists the library at path as user may see it: nothing from, or
// naming, a library that is closed to them.
func (s *Server) packagesFor(user *auth.User, path string) ([]models.VarPackage, error) {
	libraryPath, _ := s.manager.ResolveLibrary(path)
	packages, err := s.manager.GetCachedPackages(libraryPath, s.closedFoldersIn(user, libraryPath)...)
	if err != nil {
		return nil, err
	}
	if packages == nil {
		packages = []models.VarPackage{}
	}
	knows, err := s.familyFilter(user)
	if err != nil {
		return nil, err
	}
	for i := range packages {
		packages[i].ReferencedBy = knows(packages[i].ReferencedBy)
	}
	return packages, nil
}

// familyFilter returns a function that keeps only the package families user can
// see in some library.
func (s *Server) familyFilter(user *auth.User) (func(families []string) []string, error) {
	viewable, isEverything := s.viewableLibraries(user)
	if isEverything {
		return func(families []string) []string { return families }, nil
	}
	known, err := s.manager.FamiliesIn(viewable)
	if err != nil {
		return nil, err
	}
	return func(families []string) []string {
		var kept []string
		for _, family := range families {
			if known[family] {
				kept = append(kept, family)
			}
		}
		return kept
	}, nil
}

// analysesFor narrows the results of a scan to what user may see.
func (s *Server) analysesFor(user *auth.User, libraryPath string, analyses []library.PackageAnalysis) []library.PackageAnalysis {
	_, isEverything := s.viewableLibraries(user)
	if isEverything {
		return analyses
	}
	packages, err := s.packagesFor(user, libraryPath)
	if err != nil {
		s.log(fmt.Sprintf("Could not list packages: %s", utils.SanitizeForLog(err.Error())))
		return []library.PackageAnalysis{}
	}
	narrowed := make([]library.PackageAnalysis, 0, len(packages))
	for _, pkg := range packages {
		narrowed = append(narrowed, library.PackageAnalysis{
			FilePath:         pkg.FilePath,
			MissingDeps:      pkg.MissingDeps,
			IsDuplicate:      pkg.IsDuplicate,
			IsExactDuplicate: pkg.IsExactDuplicate,
			IsRemovable:      pkg.IsRemovable,
			ObsoletedBy:      pkg.ObsoletedBy,
			ReferencedBy:     pkg.ReferencedBy,
		})
	}
	return narrowed
}
