// Package takendown finds out which packages nobody can download any more. It compares
// what the online source has today with what it had before, and never guesses: without a
// complete answer it says nothing about a package.
package takendown

import (
	"context"
	"log"
	"maps"
	"sync"
	"time"

	"yavam/pkg/database"
	"yavam/pkg/hub"
	"yavam/pkg/models"
)

const (
	// answerMaxAge is also how old a sighting may be to stand for today.
	answerMaxAge = 24 * time.Hour
	// retryPause keeps a source that is down from being asked again at once.
	retryPause = time.Minute
	// secondLookPause is for packages that got no answer although the others did.
	secondLookPause = time.Hour
)

// Gap is why nobody can say what was taken down.
type Gap string

const (
	NoGap Gap = ""
	// Off means that YAVAM may not look online.
	Off Gap = "off"
	// Checking means that the first answer is on its way.
	Checking Gap = "checking"
	// Unreachable means that the source did not answer.
	Unreachable Gap = "unreachable"
)

// Hub is what the service needs of hub.Catalogue.
type Hub interface {
	Index(ctx context.Context) (*hub.Index, error)
	Files(ctx context.Context, ids []string) (map[string]hub.FoundPackage, error)
	Resource(ctx context.Context, id int) (hub.Resource, error)
}

// Store remembers what a source had.
type Store interface {
	OnlineSightings(source string) (map[string]database.OnlineSighting, error)
	RememberOnline(source string, sightings []database.OnlineSighting) error
}

// Answer is what is known right now. Do not change its maps.
type Answer struct {
	Gap Gap
	// TakenDown holds the packages that are gone, by lower-case id.
	TakenDown map[string]models.TakenDown
	// checked are the ids something can be said about.
	checked map[string]bool
}

// Knows reports whether it is certain that a package is taken down or not.
func (a Answer) Knows(id string) bool { return a.Gap == NoGap && a.checked[id] }

// Service checks in the background and keeps the answer for a day.
type Service struct {
	hub       Hub
	store     Store
	onChanged func()
	now       func() time.Time

	ctx    context.Context
	stop   context.CancelFunc
	checks sync.WaitGroup

	mu         sync.Mutex
	isChecking bool
	answer     Answer
	answeredAt time.Time
	failedAt   time.Time
	// asked are the packages of the last complete look.
	asked map[string]bool
}

// NewService calls onChanged from the background whenever the answer changed.
func NewService(source Hub, store Store, onChanged func()) *Service {
	ctx, stop := context.WithCancel(context.Background())
	return &Service{hub: source, store: store, onChanged: onChanged, now: time.Now, ctx: ctx, stop: stop}
}

// Close stops a running check and waits for it.
func (s *Service) Close() {
	s.stop()
	s.checks.Wait()
}

// TryAgain forgets a recent failure, for when the user asks to.
func (s *Service) TryAgain() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.failedAt = time.Time{}
}

// Ask returns what is known about the packages, given by file name without suffix. If
// that is too old or lacks some of them, it also starts a check.
func (s *Service) Ask(ids []string) Answer {
	s.mu.Lock()
	defer s.mu.Unlock()
	isFresh := !s.answeredAt.IsZero() && s.now().Sub(s.answeredAt) < answerMaxAge
	if !s.isChecking && s.now().Sub(s.failedAt) >= retryPause && (!isFresh || s.lacks(ids)) && s.ctx.Err() == nil {
		s.isChecking = true
		s.checks.Add(1)
		go func() {
			defer s.checks.Done()
			s.check(ids)
		}()
	}
	switch {
	case isFresh:
		return s.answer
	case s.isChecking:
		return Answer{Gap: Checking}
	}
	return Answer{Gap: Unreachable}
}

func (s *Service) lacks(ids []string) bool {
	isSecondLookDue := s.now().Sub(s.answeredAt) >= secondLookPause
	for _, id := range ids {
		key := keyOf(id)
		if !s.asked[key] || isSecondLookDue && !s.answer.checked[key] {
			return true
		}
	}
	return false
}

func (s *Service) check(ids []string) {
	look := look{hub: s.hub, now: s.now()}
	err := s.lookAt(&look, ids)
	s.mu.Lock()
	s.isChecking = false
	if err != nil {
		s.failedAt = s.now()
	} else {
		s.answer = Answer{TakenDown: look.takenDown, checked: look.checked}
		s.answeredAt, s.failedAt = s.now(), time.Time{}
		s.asked = make(map[string]bool, len(ids))
		for _, id := range ids {
			s.asked[keyOf(id)] = true
		}
	}
	s.mu.Unlock()
	if s.ctx.Err() != nil {
		return
	}
	if err != nil {
		log.Printf("[TakenDown] No answer about what is still online: %v", err)
	}
	s.onChanged()
}

func (s *Service) lookAt(look *look, ids []string) error {
	remembered, err := s.store.OnlineSightings(sourceID)
	if err != nil {
		return err
	}
	look.remembered = maps.Clone(remembered)
	if err := look.run(s.ctx, ids); err != nil {
		return err
	}
	return s.store.RememberOnline(sourceID, look.sightings)
}
