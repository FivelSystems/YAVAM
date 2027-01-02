package server

import (
	"crypto/rand"
	"encoding/hex"
	"sync"
	"time"

	"yavam/pkg/manager"
)

const bundleTicketLifetime = time.Minute

type preparedBundle struct {
	bundle    *manager.Bundle
	expiresAt time.Time
}

// bundleTickets keeps downloads that were checked but not fetched yet.
type bundleTickets struct {
	mu       sync.Mutex
	byTicket map[string]preparedBundle
}

func (t *bundleTickets) issue(bundle *manager.Bundle) (string, error) {
	raw := make([]byte, eventTicketEntropySize)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	ticket := hex.EncodeToString(raw)

	t.mu.Lock()
	defer t.mu.Unlock()
	t.removeExpired()
	if len(t.byTicket) >= maxOutstandingTickets {
		return "", ErrTicketLimitReached
	}
	if t.byTicket == nil {
		t.byTicket = make(map[string]preparedBundle)
	}
	t.byTicket[ticket] = preparedBundle{bundle: bundle, expiresAt: time.Now().Add(bundleTicketLifetime)}
	return ticket, nil
}

func (t *bundleTickets) consume(ticket string) (*manager.Bundle, bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.removeExpired()
	prepared, found := t.byTicket[ticket]
	delete(t.byTicket, ticket)
	return prepared.bundle, found
}

func (t *bundleTickets) removeExpired() {
	for ticket, prepared := range t.byTicket {
		if time.Now().After(prepared.expiresAt) {
			delete(t.byTicket, ticket)
		}
	}
}
