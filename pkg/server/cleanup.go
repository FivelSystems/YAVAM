package server

import (
	"net/http"

	"yavam/pkg/services/actions"
)

// handleFindCleanup suggests what could go from a library. Deleting goes through
// the same routes as every other action.
func (s *Server) handleFindCleanup(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var query actions.CleanupQuery
	if !s.decodeJSONBody(w, r, &query) || !s.permits(w, r, changePackages, query.Library) {
		return
	}
	result, err := s.manager.FindCleanup(r.Context(), s.viewerFor(userOf(r)), query)
	if err != nil {
		s.writeManagerError(w, err)
		return
	}
	s.writeJSON(w, result)
}
