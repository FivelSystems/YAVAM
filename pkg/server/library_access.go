package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"sync"
	"time"

	"yavam/pkg/manager"
	"yavam/pkg/models"
	"yavam/pkg/services/auth"
	"yavam/pkg/utils"
)

// permission is what a device wants to do with the packages of a library.
type permission int

const (
	viewPackages permission = iota
	downloadPackages
	downloadManyPackages
	changePackages
)

const (
	codeLibraryLocked = "library-locked"
	codeNotPermitted  = "not-permitted"
	codeAddingPaused  = "adding-paused"

	messageLibraryDenied = "Access denied to this library path"
	messageLibraryLocked = "This library is locked"
	messageNotPermitted  = "This library does not allow that from other devices"
)

// accessRefusal explains why a device may not do something with a library.
type accessRefusal struct {
	status  int
	code    string
	message string
}

// openedLibraries remembers which locked libraries each session opened. It lives
// in memory only, so a restart locks everything again.
type openedLibraries struct {
	mu        sync.Mutex
	bySession map[string]map[string]bool
}

func (o *openedLibraries) open(sessionID, libraryPath string) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if o.bySession == nil {
		o.bySession = make(map[string]map[string]bool)
	}
	if o.bySession[sessionID] == nil {
		o.bySession[sessionID] = make(map[string]bool)
	}
	o.bySession[sessionID][utils.CanonPath(libraryPath)] = true
}

func (o *openedLibraries) isOpen(sessionID, libraryPath string) bool {
	o.mu.Lock()
	defer o.mu.Unlock()
	return o.bySession[sessionID][utils.CanonPath(libraryPath)]
}

// closeForEveryone asks every session for the password again.
func (o *openedLibraries) closeForEveryone(libraryPath string) {
	o.mu.Lock()
	defer o.mu.Unlock()
	for _, opened := range o.bySession {
		delete(opened, utils.CanonPath(libraryPath))
	}
}

// LockLibraryAgain closes a library on every device that opened it. Call it when
// the library is locked or its password changes.
func (s *Server) LockLibraryAgain(libraryPath string) {
	s.opened.closeForEveryone(libraryPath)
}

// LibrariesChanged tells every device to read the list of libraries again.
func (s *Server) LibrariesChanged() {
	s.Broadcast("libraries:changed", nil)
}

// refusalFor decides what user may do with library. A nil user is a guest, who
// can only look at libraries that are not locked.
func (s *Server) refusalFor(user *auth.User, library models.Library, wanted permission) *accessRefusal {
	if !library.IsVisible || (user == nil && library.IsLocked) {
		return &accessRefusal{status: http.StatusForbidden, message: messageLibraryDenied}
	}
	if library.IsLocked && !s.opened.isOpen(user.ID, library.Path) {
		return &accessRefusal{status: http.StatusLocked, code: codeLibraryLocked, message: messageLibraryLocked}
	}
	allowed := wanted == viewPackages
	if user != nil {
		switch wanted {
		case downloadPackages:
			allowed = library.CanDownload
		case downloadManyPackages:
			allowed = library.CanDownloadMany
		case changePackages:
			allowed = library.CanEdit
		}
	}
	if !allowed {
		return &accessRefusal{status: http.StatusForbidden, code: codeNotPermitted, message: messageNotPermitted}
	}
	return nil
}

// refusalAt is refusalFor for whatever library holds path. A path outside every
// library gets the same answer as a hidden library, so neither can be probed.
func (s *Server) refusalAt(user *auth.User, path string, wanted permission) *accessRefusal {
	library, found := s.manager.LibraryAt(path)
	if !found {
		return &accessRefusal{status: http.StatusForbidden, message: messageLibraryDenied}
	}
	return s.refusalFor(user, library, wanted)
}

// permits answers the request with a refusal and returns false unless the device
// behind it may do what it wants with every path.
func (s *Server) permits(w http.ResponseWriter, r *http.Request, wanted permission, paths ...string) bool {
	user := userOf(r)
	for _, path := range paths {
		if refusal := s.refusalAt(user, path, wanted); refusal != nil {
			if refusal.status == http.StatusForbidden {
				s.logRefusal(libraryRefusalPrefix+utils.SanitizeForLog(path), fmt.Sprintf("Access denied: %s", utils.SanitizeForLog(path)))
			}
			s.writeRefusal(w, refusal)
			return false
		}
	}
	return true
}

func (s *Server) writeRefusal(w http.ResponseWriter, refusal *accessRefusal) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(refusal.status)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": false,
		"message": refusal.message,
		"code":    refusal.code,
	})
}

// acceptsPackages answers the request with a refusal and returns false if the game
// would not load packages from the library.
func (s *Server) acceptsPackages(w http.ResponseWriter, libraryPath string) bool {
	if !s.manager.PauseOf(libraryPath).IsRefused {
		return true
	}
	s.writeRefusal(w, &accessRefusal{status: http.StatusConflict, code: codeAddingPaused, message: manager.ErrAddingPaused.Error()})
	return false
}

// closedFoldersIn returns the libraries inside libraryPath that user cannot see
// into. A library can hold another one with stricter settings.
func (s *Server) closedFoldersIn(user *auth.User, libraryPath string) []string {
	var closed []string
	for _, library := range s.manager.Libraries() {
		isNested := utils.IsInsideFolder(library.Path, libraryPath) && utils.CanonPath(library.Path) != utils.CanonPath(libraryPath)
		if isNested && s.refusalFor(user, library, viewPackages) != nil {
			closed = append(closed, library.Path)
		}
	}
	return closed
}

// viewableLibraries returns the libraries user can look into, and whether those
// are all there are.
func (s *Server) viewableLibraries(user *auth.User) (viewable []models.Library, isEverything bool) {
	all := s.manager.Libraries()
	for _, library := range all {
		if s.refusalFor(user, library, viewPackages) == nil {
			viewable = append(viewable, library)
		}
	}
	return viewable, len(viewable) == len(all)
}

// deviceLibrary is what a device learns about a library. A locked one shows its
// name and nothing else until it is opened.
type deviceLibrary struct {
	models.Library
	IsOpen bool `json:"isOpen"`
}

func (s *Server) librariesFor(user *auth.User) []deviceLibrary {
	shown := []deviceLibrary{}
	for _, library := range s.manager.Libraries() {
		refusal := s.refusalFor(user, library, viewPackages)
		switch {
		case refusal == nil:
			if user == nil {
				library.CanEdit, library.CanDownload, library.CanDownloadMany = false, false, false
			}
			library = s.manager.WithPauses([]models.Library{library})[0]
			library.CanSwitch = false // only at the computer
			shown = append(shown, deviceLibrary{Library: library, IsOpen: true})
		case refusal.code == codeLibraryLocked:
			shown = append(shown, deviceLibrary{Library: models.Library{
				Path: library.Path, Label: library.Label, IsVisible: true, IsLocked: true, HasPassword: library.HasPassword,
			}})
		}
	}
	return shown
}

// unlockThrottles slows password guessing per library, apart from signing in, so
// that opening one library never forgives wrong guesses at another.
type unlockThrottles struct {
	mu        sync.Mutex
	byLibrary map[string]*LoginThrottle
}

func (t *unlockThrottles) of(libraryPath string) *LoginThrottle {
	t.mu.Lock()
	defer t.mu.Unlock()
	key := utils.CanonPath(libraryPath)
	if t.byLibrary == nil {
		t.byLibrary = make(map[string]*LoginThrottle)
	}
	if t.byLibrary[key] == nil {
		t.byLibrary[key] = NewLoginThrottle(time.Now, loginThrottleBaseDelay, loginThrottleMaxDelay)
	}
	return t.byLibrary[key]
}
