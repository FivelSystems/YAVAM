package server

import (
	"sync"

	"yavam/pkg/models"
	"yavam/pkg/services/auth"
	"yavam/pkg/services/library"
)

const scanNewsEvent = "library:reading"

// scanNews is what other devices learn about a scan. It holds no names and, because
// closed folders inside the library count as well, no numbers of packages.
type scanNews struct {
	Stage     library.ScanStage `json:"stage,omitempty"`
	Percent   int               `json:"percent"`
	IsOver    bool              `json:"isOver"`
	HasFailed bool              `json:"hasFailed"`
}

// AnnounceScan tells the devices that may see a library how far its scan is. The one
// that asked for it hears more already; by is nil for the computer itself. Call the
// second function when the scan is over.
func (s *Server) AnnounceScan(libraryPath string, by *auth.User) (report func(library.ScanStageProgress), end func(isComplete bool)) {
	found, isLibrary := s.manager.LibraryAt(libraryPath)
	if !isLibrary {
		return func(library.ScanStageProgress) {}, func(bool) {}
	}
	send := func(news scanNews) {
		s.sendEvent(scanNewsEvent, models.ScanEvent{LibraryPath: found.Path, Payload: news}, func(user *auth.User) bool {
			return (by == nil || user.ID != by.ID) && s.refusalFor(user, found, viewPackages) == nil
		})
	}

	var mu sync.Mutex
	var last scanNews
	report = func(progress library.ScanStageProgress) {
		news := scanNews{Stage: progress.Stage}
		if progress.Total > 0 {
			news.Percent = min(100, progress.Current*100/progress.Total)
		}
		mu.Lock()
		defer mu.Unlock()
		if news != last {
			last = news
			send(news)
		}
	}
	end = func(isComplete bool) { send(scanNews{IsOver: true, HasFailed: !isComplete}) }
	return report, end
}
