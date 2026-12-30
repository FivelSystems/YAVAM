package server

import (
	"context"
	"net/http"
	"testing"
	"time"
)

// Well under the 15 s keep-alive, which used to be the first byte a quiet stream sent.
const streamOpenDeadline = 5 * time.Second

func TestEvents_StreamOpensAtOnceAndIsAlreadyRegistered(t *testing.T) {
	s, _ := startEventTestServer(t, t.TempDir())
	s.clientsMu.Lock()
	clientsBefore := len(s.clients)
	s.clientsMu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), streamOpenDeadline)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+s.boundAddr+"/api/events", nil)
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Authorization", "Bearer valid")

	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatalf("stream did not open within %v: %v", streamOpenDeadline, err)
	}
	defer response.Body.Close()

	s.clientsMu.Lock()
	defer s.clientsMu.Unlock()
	if len(s.clients) != clientsBefore+1 {
		t.Fatalf("clients = %d after open, want %d", len(s.clients), clientsBefore+1)
	}
}
