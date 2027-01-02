package server

import (
	"context"
	"net/http"

	"yavam/pkg/manager"
	"yavam/pkg/services/actions"
)

// OwnFilesChangedEvent tells that the answers about the user's own files changed. It
// says nothing about them.
const OwnFilesChangedEvent = "own-files:changed"

// OwnFilesChanged tells every device to ask again.
func (s *Server) OwnFilesChanged() { s.Broadcast(OwnFilesChangedEvent, nil) }

type fileQuestion struct {
	FilePath string `json:"filePath"`
}

// handleUsage names only packages the device may see.
func (s *Server) handleUsage() http.HandlerFunc {
	return questionHandler(s, func(_ context.Context, viewer manager.Viewer, _ struct{}) (manager.Usage, error) {
		return s.manager.UsageFor(viewer)
	})
}

// handleFindOwnFilesUsing only says whether own files of the user need a package.
// Their names, places and number stay on the computer.
func (s *Server) handleFindOwnFilesUsing() http.HandlerFunc {
	return questionHandler(s, func(_ context.Context, viewer manager.Viewer, asked fileQuestion) (actions.OwnFilesAnswer, error) {
		return s.manager.OwnFilesUsing(viewer, asked.FilePath)
	})
}
