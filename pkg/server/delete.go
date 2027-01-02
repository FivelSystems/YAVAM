package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"path/filepath"

	yavamfs "yavam/pkg/fs"
	"yavam/pkg/manager"
	"yavam/pkg/services/activity"
	"yavam/pkg/utils"
)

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
