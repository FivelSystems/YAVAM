package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"path/filepath"

	yavamfs "yavam/pkg/fs"
	"yavam/pkg/manager"
	"yavam/pkg/models"
	"yavam/pkg/services/activity"
	"yavam/pkg/services/library"
	"yavam/pkg/utils"
)

// handleCleanup removes one file suggested by Cleanup, if the suggestion still holds.
func (s *Server) handleCleanup(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var req struct {
		LibraryPath string             `json:"libraryPath"`
		Item        models.CleanupItem `json:"item"`
	}
	if !s.decodeJSONBody(w, r, &req) {
		return
	}

	if !s.permits(w, r, changePackages, req.Item.FilePath) {
		return
	}
	s.writeDeleteResult(w, r, req.Item.FilePath, s.manager.CleanUpPackage(req.LibraryPath, req.Item))
}

// writeDeleteResult answers a request to send filePath to the recycle bin.
func (s *Server) writeDeleteResult(w http.ResponseWriter, r *http.Request, filePath string, err error) {
	name := utils.SanitizeForLog(filepath.Base(filePath))
	status := http.StatusOK
	body := map[string]interface{}{"success": err == nil}

	switch {
	case err == nil:
		s.recordPackage(r, activity.Deleted, filePath)
	case errors.Is(err, yavamfs.ErrFileNotFound):
		s.log(fmt.Sprintf("Delete skipped, file already missing: %s", name))
		body["alreadyMissing"] = true
	case errors.Is(err, yavamfs.ErrUnsafeRecycleBinVolume):
		s.log(fmt.Sprintf("Delete refused, unsafe recycle bin volume: %s", name))
		status = http.StatusConflict
		body["unsafeVolume"] = true
		body["message"] = "This location has no recycle bin; refusing to delete without explicit confirmation"
	case errors.Is(err, library.ErrCleanupRefused):
		s.log(fmt.Sprintf("Cleanup refused: %s: %s", name, utils.SanitizeForLog(err.Error())))
		status = http.StatusConflict
		body["message"] = err.Error()
	case errors.Is(err, manager.ErrPathNotAllowed):
		s.log(fmt.Sprintf("Delete refused, path not allowed: %s", name))
		s.writeManagerError(w, err)
		return
	default:
		s.log(fmt.Sprintf("Error deleting package: %s", utils.SanitizeForLog(err.Error())))
		status = http.StatusInternalServerError
		body["message"] = err.Error()
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(body)
}
