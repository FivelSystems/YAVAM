package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"

	"yavam/pkg/models"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/library"
	"yavam/pkg/utils"
)

// handleScan reads a library from the disk. Its events go only to the session
// that asked, because they name every package of the library.
func (s *Server) handleScan(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.Header().Set("Pragma", "no-cache")
	w.Header().Set("Expires", "0")
	w.Header().Set("Content-Type", "application/json")

	targetPath := r.URL.Query().Get("path")
	if targetPath == "" {
		s.writeError(w, "No library path selected", http.StatusBadRequest)
		return
	}
	// Refused before the running scan is cancelled, so one bad request cannot
	// disturb another device.
	if !s.manager.IsConfiguredLibrary(targetPath) {
		subject := utils.SanitizeForLog(targetPath)
		s.logRefusal(libraryRefusalPrefix+subject, fmt.Sprintf("Access denied. Target is not a configured library: %s", subject))
		s.writeError(w, messageLibraryDenied, http.StatusForbidden)
		return
	}
	if !s.permits(w, r, changePackages, targetPath) {
		return
	}

	user := userOf(r)
	libraryPath, _ := s.manager.ResolveLibrary(targetPath)
	ctx, finish := s.beginScan(r.Context(), user)
	defer finish()

	reportToOthers, endForOthers := s.AnnounceScan(libraryPath, user)
	packages, err := s.scanFor(ctx, user, libraryPath, reportToOthers)
	endForOthers(err == nil)
	if errors.Is(err, context.Canceled) {
		return
	}
	if err != nil {
		s.sendScanEvent(user, libraryPath, "scan:error", err.Error())
		s.writeError(w, err.Error(), http.StatusInternalServerError)
		return
	}
	// First, because a window gets its list again for this unless its scan still runs.
	if s.manager.OnLibraryChanged != nil {
		s.manager.OnLibraryChanged(libraryPath)
	}
	s.sendScanEvent(user, libraryPath, "scan:complete", true)
	json.NewEncoder(w).Encode(packages)
}

// beginScan stops the running scan, waits for it, and registers the next one.
func (s *Server) beginScan(parent context.Context, user *auth.User) (context.Context, func()) {
	s.stopScan()

	ctx, cancel := context.WithCancel(parent)
	s.scanMu.Lock()
	s.scanCancel = cancel
	s.scanOwner = sessionID(user)
	s.scanMu.Unlock()

	s.scanWg.Add(1)
	return ctx, func() {
		cancel()
		s.scanWg.Done()
	}
}

func (s *Server) stopScan() {
	s.scanMu.Lock()
	if s.scanCancel != nil {
		s.scanCancel()
	}
	s.scanMu.Unlock()
	s.scanWg.Wait()
}

func (s *Server) scanFor(ctx context.Context, user *auth.User, libraryPath string, reportToOthers func(library.ScanStageProgress)) ([]models.VarPackage, error) {
	closedFolders := s.closedFoldersIn(user, libraryPath)
	isClosed := func(path string) bool {
		for _, folder := range closedFolders {
			if utils.IsInsideFolder(path, folder) {
				return true
			}
		}
		return false
	}

	var found []models.VarPackage
	err := s.manager.ScanFull(ctx, libraryPath,
		func(pkg models.VarPackage) {
			if isClosed(pkg.FilePath) {
				return
			}
			found = append(found, pkg)
			s.sendScanEvent(user, libraryPath, "package:discovered", pkg)
		},
		func(pkg models.VarPackage) {
			if !isClosed(pkg.FilePath) {
				s.sendScanEvent(user, libraryPath, "package:scanned", pkg)
			}
		},
		func(analyses []library.PackageAnalysis) {
			s.sendScanEvent(user, libraryPath, "scan:analysis:complete", s.analysesFor(user, libraryPath, analyses))
		},
		func(progress library.ScanStageProgress) {
			reportToOthers(progress)
			if progress.Stage == library.StageDiscovery && progress.Done {
				// The window waits for this many packages before it shows any.
				progress.Current, progress.Total = len(found), len(found)
			}
			s.sendScanEvent(user, libraryPath, "scan:stage", progress)
		},
	)
	return found, err
}

// handleScanCancel stops the scan this session started. Scans of other devices
// keep running.
func (s *Server) handleScanCancel(w http.ResponseWriter, r *http.Request) {
	s.scanMu.Lock()
	isOwner := s.scanOwner == sessionID(userOf(r))
	s.scanMu.Unlock()
	if isOwner {
		s.stopScan()
	}
	json.NewEncoder(w).Encode(map[string]bool{"success": true})
}
