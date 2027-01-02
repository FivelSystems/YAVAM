package server

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"yavam/pkg/hub"
	"yavam/pkg/manager"
	"yavam/pkg/models"
	"yavam/pkg/services/discover"
	"yavam/pkg/services/jobs"
	"yavam/pkg/utils"
)

// OnlineChangedEvent says that the person at the computer turned looking online
// on or off. Its data is whether it is on.
const OnlineChangedEvent = "online:changed"

const (
	codeOnlineOff = "online-off"
	codeHubDown   = "hub-down"
)

// OnlineChanged passes the switch on to every device.
func (s *Server) OnlineChanged(isEnabled bool) { s.Broadcast(OnlineChangedEvent, isEnabled) }

// handleOnlineStatus lets a device know whether it can look online. Only the
// computer itself can change that.
func (s *Server) handleOnlineStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	s.writeJSON(w, map[string]bool{"isOnline": s.manager.IsOnline()})
}

// questionHandler answers a question about packages here and online for a signed-in
// device. Guests are refused, so that strangers cannot send requests through this
// computer.
func questionHandler[Question, Answer any](s *Server, ask func(ctx context.Context, viewer manager.Viewer, question Question) (Answer, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			s.writeError(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		user := userOf(r)
		if user == nil || user.ID == jobs.Host {
			s.writeError(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
		var question Question
		if !s.decodeJSONBody(w, r, &question) {
			return
		}
		answer, err := ask(r.Context(), s.viewerFor(user), question)
		if err != nil {
			s.writeQuestionError(w, err)
			return
		}
		s.writeJSON(w, answer)
	}
}

// TakenDownChangedEvent tells that the answer about packages that left the internet
// changed. It names none of them.
const TakenDownChangedEvent = "taken-down:changed"

// TakenDownChanged tells every device to ask again.
func (s *Server) TakenDownChanged() { s.Broadcast(TakenDownChangedEvent, nil) }

// handleTakenDown names only packages the device may see.
func (s *Server) handleTakenDown() http.HandlerFunc {
	return questionHandler(s, func(_ context.Context, viewer manager.Viewer, _ struct{}) (manager.TakenDown, error) {
		return s.manager.TakenDownFor(viewer)
	})
}

type relatedQuestion struct {
	IDs []string `json:"ids"`
}

// handleLocateDependencies names only copies in libraries the device may open.
func (s *Server) handleLocateDependencies() http.HandlerFunc {
	return questionHandler(s, func(_ context.Context, viewer manager.Viewer, asked relatedQuestion) (map[string]models.DependencyLocation, error) {
		return s.manager.LocateDependencies(viewer, asked.IDs), nil
	})
}

type libraryQuestion struct {
	Library string `json:"library"`
}

type packageQuestion struct {
	Library string `json:"library"`
	ID      string `json:"id"`
}

type missingQuestion struct {
	FilePath string `json:"filePath"`
	IsOnline bool   `json:"isOnline"`
}

func (s *Server) handleOnlineCount() http.HandlerFunc {
	return questionHandler(s, func(ctx context.Context, viewer manager.Viewer, asked libraryQuestion) (discover.Counts, error) {
		return s.manager.CountOnline(ctx, viewer, asked.Library)
	})
}

func (s *Server) handleOnlineDetail() http.HandlerFunc {
	return questionHandler(s, func(ctx context.Context, viewer manager.Viewer, asked packageQuestion) (discover.Detail, error) {
		return s.manager.DescribeOnline(ctx, viewer, asked.Library, asked.ID)
	})
}

func (s *Server) handleFindMissing() http.HandlerFunc {
	return questionHandler(s, func(ctx context.Context, viewer manager.Viewer, asked missingQuestion) ([]discover.Needed, error) {
		return s.manager.FindMissing(ctx, viewer, asked.FilePath, asked.IsOnline)
	})
}

func (s *Server) handleFindFreeAgain() http.HandlerFunc {
	return questionHandler(s, func(ctx context.Context, viewer manager.Viewer, asked libraryQuestion) (discover.FreeAgain, error) {
		return s.manager.FindFreeAgain(ctx, viewer, asked.Library)
	})
}

func (s *Server) writeQuestionError(w http.ResponseWriter, err error) {
	refusal := &accessRefusal{status: http.StatusInternalServerError, message: "This did not work"}
	switch {
	case errors.Is(err, manager.ErrOnlineOff):
		refusal = &accessRefusal{status: http.StatusConflict, code: codeOnlineOff, message: err.Error()}
	case errors.Is(err, hub.ErrUnreachable):
		refusal = &accessRefusal{status: http.StatusBadGateway, code: codeHubDown, message: hub.ErrUnreachable.Error()}
	case errors.Is(err, discover.ErrUnknownPackage):
		refusal = &accessRefusal{status: http.StatusNotFound, message: discover.ErrUnknownPackage.Error()}
	case errors.Is(err, manager.ErrPathNotAllowed):
		refusal = &accessRefusal{status: http.StatusForbidden, message: err.Error()}
	case errors.Is(err, context.Canceled):
		return
	}
	s.log(fmt.Sprintf("A question could not be answered: %s", utils.SanitizeForLog(err.Error())))
	s.writeRefusal(w, refusal)
}
