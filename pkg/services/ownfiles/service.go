// Package ownfiles learns which packages the user's own scenes, looks and presets
// use. They lie in Custom and Saves, next to the AddonPackages folder of a game.
package ownfiles

import (
	"context"
	"log"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"

	"yavam/pkg/database"
	"yavam/pkg/utils"
)

// State says how far the answer can be trusted.
type State string

const (
	// Off means that no library belongs to a game, so there is nothing to read.
	Off     State = "off"
	Reading State = "reading"
	// Partial means that something could not be read.
	Partial State = "partial"
	Done    State = "done"
)

// staleAfter is how old an answer may get before the folders are looked at again.
const staleAfter = 30 * time.Second

// File is a file of the user that names packages.
type File struct {
	Game    string
	RelPath string
	// Uses are lower-cased, such as "creator.package.latest".
	Uses []string
}

// Snapshot is what is known right now. It is shared and must not be changed.
type Snapshot struct {
	State State
	Files []File
	// RealPaths are the folders behind libraries that are links, by canonical path.
	RealPaths map[string]string
}

// Store remembers what was read, so only changed files are opened again.
type Store interface {
	OwnFiles(game string) (files []database.OwnFile, isComplete bool, err error)
	SaveOwnFiles(game string, changed []database.OwnFile, gone []string, isComplete bool) error
	KeepOwnFilesOf(games []string) error
}

// Service reads in the background, one pass at a time.
type Service struct {
	store Store
	// onChange is called after a pass that changed the answer.
	onChange func()
	ctx      context.Context
	stop     context.CancelFunc
	passes   sync.WaitGroup

	mu        sync.Mutex
	libraries []string
	isRunning bool
	isWanted  bool // once more, because something changed during a pass
	readAt    time.Time
	known     Snapshot
	knownFor  string
}

// NewService returns a service that has not read anything yet.
func NewService(store Store, onChange func()) *Service {
	ctx, stop := context.WithCancel(context.Background())
	return &Service{store: store, onChange: onChange, ctx: ctx, stop: stop}
}

// Close stops reading and waits until it has ended.
func (s *Service) Close() {
	s.stop()
	s.passes.Wait()
}

func keyOf(libraries []string) string {
	canonical := make([]string, 0, len(libraries))
	for _, library := range libraries {
		canonical = append(canonical, utils.CanonPath(library))
	}
	slices.Sort(canonical)
	return strings.Join(canonical, "|")
}

// Snapshot answers at once for the given libraries. If the answer is missing or
// old, it starts reading; onChange tells when there is a better one.
func (s *Service) Snapshot(libraries []string) Snapshot {
	if len(gamesOf(libraries)) == 0 {
		return Snapshot{State: Off}
	}
	s.mu.Lock()
	known, isCurrent, isStale := s.known, s.knownFor == keyOf(libraries), time.Since(s.readAt) > staleAfter
	s.mu.Unlock()
	if !isCurrent || isStale {
		s.Refresh(libraries)
	}
	if !isCurrent {
		known.State = Reading
	}
	return known
}

// Refresh looks at the folders again in the background.
func (s *Service) Refresh(libraries []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.ctx.Err() != nil {
		return
	}
	s.libraries, s.isWanted = slices.Clone(libraries), true
	if s.isRunning {
		return
	}
	s.isRunning = true
	s.passes.Add(1)
	go s.run()
}

func (s *Service) run() {
	defer s.passes.Done()
	for {
		s.mu.Lock()
		if !s.isWanted || s.ctx.Err() != nil {
			s.isRunning = false
			s.mu.Unlock()
			return
		}
		s.isWanted = false
		libraries := s.libraries
		s.mu.Unlock()

		s.readAll(libraries)
	}
}

func (s *Service) readAll(libraries []string) {
	games := gamesOf(libraries)
	next := Snapshot{State: Done, RealPaths: realPathsOf(libraries)}
	hasChanged := false
	for _, game := range games {
		files, isComplete, isNew := s.readGame(game)
		if s.ctx.Err() != nil {
			return
		}
		next.Files = append(next.Files, files...)
		hasChanged = hasChanged || isNew
		if !isComplete {
			next.State = Partial
		}
	}
	if err := s.store.KeepOwnFilesOf(games); err != nil {
		log.Printf("[OwnFiles] Could not forget old folders: %v", err)
	}

	s.mu.Lock()
	key := keyOf(libraries)
	hasChanged = hasChanged || s.knownFor != key || s.known.State != next.State
	s.known, s.knownFor, s.readAt = next, key, time.Now()
	s.mu.Unlock()
	if hasChanged && s.onChange != nil {
		s.onChange()
	}
}

// readGame brings what is stored about a game up to date. A game that cannot be
// reached, such as on an unplugged drive, keeps what was read last.
func (s *Service) readGame(game string) (files []File, isComplete, hasChanged bool) {
	stored, wasComplete, err := s.store.OwnFiles(game)
	if err != nil {
		log.Printf("[OwnFiles] Could not read what is stored: %v", err)
		return nil, false, true
	}
	known := make(map[string]database.OwnFile, len(stored))
	for _, file := range stored {
		known[strings.ToLower(file.RelPath)] = file
	}
	if _, err := os.Stat(game); err != nil {
		return usedBy(game, known), wasComplete, false
	}

	reader := &folderReader{ctx: s.ctx, game: game, known: known, visited: make(map[string]bool), present: make(map[string]bool)}
	if reader.read() != nil || s.ctx.Err() != nil {
		return nil, false, false
	}
	gone := reader.gone()
	isComplete = reader.unread == 0
	hasChanged = len(reader.changed) > 0 || len(gone) > 0
	if hasChanged || isComplete != wasComplete {
		if err := s.store.SaveOwnFiles(game, reader.changed, gone, isComplete); err != nil {
			log.Printf("[OwnFiles] Could not store what was read: %v", err)
		}
	}
	for _, relPath := range gone {
		delete(known, strings.ToLower(relPath))
	}
	for _, file := range reader.changed {
		known[strings.ToLower(file.RelPath)] = file
	}
	if reader.unread > 0 {
		log.Printf("[OwnFiles] %d items could not be read", reader.unread)
	}
	return usedBy(game, known), isComplete, hasChanged
}

func usedBy(game string, known map[string]database.OwnFile) []File {
	var files []File
	for _, file := range known {
		if len(file.Uses) > 0 {
			files = append(files, File{Game: game, RelPath: file.RelPath, Uses: file.Uses})
		}
	}
	slices.SortFunc(files, func(a, b File) int { return strings.Compare(strings.ToLower(a.RelPath), strings.ToLower(b.RelPath)) })
	return files
}

func realPathsOf(libraries []string) map[string]string {
	paths := make(map[string]string)
	for _, library := range libraries {
		if real, err := filepath.EvalSymlinks(library); err == nil && utils.CanonPath(real) != utils.CanonPath(library) {
			paths[utils.CanonPath(library)] = real
		}
	}
	return paths
}
