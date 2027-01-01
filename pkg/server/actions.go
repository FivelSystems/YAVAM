package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"mime"
	"net/http"
	"path/filepath"
	"slices"

	"yavam/pkg/hub"
	"yavam/pkg/manager"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/activity"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/jobs"
	"yavam/pkg/utils"
)

var errJobNotPermitted = errors.New(messageNotPermitted)

type actionRequest struct {
	Request actions.Request `json:"request"`
	// Confirmed are the keys of the copies the user agreed to.
	Confirmed []string `json:"confirmed"`
}

// viewerFor says what a signed-in device may see and do.
func (s *Server) viewerFor(user *auth.User) manager.Viewer {
	libraries, _ := s.viewableLibraries(user)
	return manager.Viewer{
		Owner:           sessionID(user),
		Libraries:       libraries,
		ClosedFoldersIn: func(path string) []string { return s.closedFoldersIn(user, path) },
	}
}

// decodeAction reads the request of a signed-in device, and answers if it cannot.
func (s *Server) decodeAction(w http.ResponseWriter, r *http.Request) (actionRequest, *auth.User, bool) {
	var req actionRequest
	if r.Method != http.MethodPost {
		s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return req, nil, false
	}
	user := userOf(r)
	if user == nil || user.ID == jobs.Host {
		s.writeError(w, "Unauthorized", http.StatusUnauthorized)
		return req, nil, false
	}
	return req, user, s.decodeJSONBody(w, r, &req)
}

func (s *Server) handleActionPlan(w http.ResponseWriter, r *http.Request) {
	req, user, ok := s.decodeAction(w, r)
	if !ok {
		return
	}
	plan, err := s.manager.PlanAction(s.viewerFor(user), req.Request)
	if err != nil {
		s.writeActionError(w, err)
		return
	}
	s.writeJSON(w, plan)
}

func (s *Server) handleActionStart(w http.ResponseWriter, r *http.Request) {
	req, user, ok := s.decodeAction(w, r)
	if !ok {
		return
	}
	record := s.recorderOf(r, req.Request.Mode)
	id, err := s.manager.StartAction(s.viewerFor(user), req.Request, req.Confirmed, record)
	if err != nil {
		s.writeActionError(w, err)
		return
	}
	s.writeJSON(w, map[string]string{"jobId": id})
}

// recorderOf notes what a device did to each package once it is done.
func (s *Server) recorderOf(r *http.Request, mode actions.Mode) func([]jobs.Item) {
	kind, isRecorded := map[actions.Mode]activity.Kind{
		actions.Enable: activity.Enabled, actions.Disable: activity.Disabled,
		actions.Delete: activity.Deleted, actions.Install: activity.Installed,
	}[mode]
	if !isRecorded {
		return nil
	}
	return func(finished []jobs.Item) {
		for _, item := range finished {
			s.recordPackage(r, kind, item.Name)
		}
	}
}

func (s *Server) writeActionError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, manager.ErrNothingToDo):
		s.writeError(w, err.Error(), http.StatusConflict)
	case errors.Is(err, manager.ErrOverLimit):
		s.writeError(w, err.Error(), http.StatusForbidden)
	case errors.Is(err, manager.ErrOnlineOff) || errors.Is(err, hub.ErrUnreachable):
		s.writeQuestionError(w, err)
	case errors.Is(err, actions.ErrUnknownMode):
		s.writeError(w, err.Error(), http.StatusBadRequest)
	default:
		s.log(fmt.Sprintf("Action failed: %s", utils.SanitizeForLog(err.Error())))
		s.writeError(w, "This did not work", http.StatusInternalServerError)
	}
}

func (s *Server) writeJSON(w http.ResponseWriter, value interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	json.NewEncoder(w).Encode(value)
}

// handleActionDownload checks a download and answers with an address that works
// once, because a browser cannot send the session along when it saves a file.
func (s *Server) handleActionDownload(w http.ResponseWriter, r *http.Request) {
	req, user, ok := s.decodeAction(w, r)
	if !ok {
		return
	}
	bundle, err := s.manager.PrepareBundle(s.viewerFor(user), req.Request, req.Confirmed)
	if err != nil {
		s.writeActionError(w, err)
		return
	}
	ticket, err := s.bundles.issue(bundle)
	if err != nil {
		s.writeError(w, "Too many downloads are waiting", http.StatusTooManyRequests)
		return
	}
	for _, name := range bundle.Files() {
		s.recordPackage(r, activity.Downloaded, name)
	}
	s.writeJSON(w, map[string]string{"url": "/api/bundle?ticket=" + ticket})
}

// handleBundle sends a prepared download. The ticket is the permission: it can
// only be had signed in, works once and expires soon.
func (s *Server) handleBundle(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	bundle, ok := s.bundles.consume(r.URL.Query().Get("ticket"))
	if !ok {
		s.writeError(w, "This download is no longer available. Start it again.", http.StatusGone)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if path, name, isSingle := bundle.Single(); isSingle {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", attachmentNamed(name))
		http.ServeFile(w, r, path)
		return
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", attachmentNamed(bundle.Name))
	if err := bundle.WriteTo(r.Context(), w, func(int64) {}); err != nil {
		s.log(fmt.Sprintf("Download broke off: %s", utils.SanitizeForLog(err.Error())))
		// Cutting the connection is the only way left to tell the browser that the
		// file is not complete.
		panic(http.ErrAbortHandler)
	}
}

func attachmentNamed(name string) string {
	return mime.FormatMediaType("attachment", map[string]string{"filename": filepath.Base(name)})
}

func (s *Server) handleJobs(w http.ResponseWriter, r *http.Request) {
	user := userOf(r)
	if user == nil || user.ID == jobs.Host {
		s.writeError(w, "Unauthorized", http.StatusUnauthorized)
		return
	}
	if r.Method == http.MethodGet {
		s.writeJSON(w, s.manager.Jobs.List(user.ID))
		return
	}
	if r.Method != http.MethodPost {
		s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		ID     string `json:"id"`
		Action string `json:"action"`
	}
	if !s.decodeJSONBody(w, r, &req) {
		return
	}
	var err error
	switch req.Action {
	case "stop":
		err = s.manager.Jobs.Stop(user.ID, req.ID)
	case "continue":
		err = s.continueJob(user, req.ID)
	case "dismiss":
		s.manager.Jobs.Dismiss(user.ID, req.ID)
	default:
		s.writeError(w, "Unknown action", http.StatusBadRequest)
		return
	}
	if err != nil {
		s.writeError(w, err.Error(), http.StatusNotFound)
		return
	}
	s.writeJSON(w, map[string]bool{"success": true})
}

// continueJob takes a job up again only if the device may still change every
// library it works in: the owner may have taken that away since.
func (s *Server) continueJob(user *auth.User, id string) error {
	sources, targets, err := s.manager.Jobs.LibrariesOf(user.ID, id)
	if err != nil {
		return err
	}
	isRefused := func(wanted permission) func(path string) bool {
		return func(path string) bool { return s.refusalAt(user, path, wanted) != nil }
	}
	if slices.ContainsFunc(sources, isRefused(downloadPackages)) || slices.ContainsFunc(targets, isRefused(changePackages)) {
		return errJobNotPermitted
	}
	return s.manager.Jobs.Continue(user.ID, id)
}

// JobsChanged sends a device its jobs.
func (s *Server) JobsChanged(owner string) {
	s.SendToSession(owner, "jobs:changed", s.manager.Jobs.List(owner))
}

// SessionEnded stops what a device started before it was signed out.
func (s *Server) SessionEnded(id string) {
	if id != jobs.Host {
		s.manager.Jobs.StopOwner(id)
	}
}
