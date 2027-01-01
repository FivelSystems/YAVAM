package main

import (
	"errors"
	"slices"
	"testing"
)

func TestAskingTwiceStartsOneNewProcess(t *testing.T) {
	var started [][]string
	var failure error
	app := &App{pendingFactoryReset: true, restart: func(_ func(), args ...string) error {
		started = append(started, args)
		return failure
	}}

	failure = errors.New("access denied")
	if err := app.RestartApp(); !errors.Is(err, failure) {
		t.Fatalf("err = %v", err)
	}
	failure = nil
	app.pendingFactoryReset = true
	for range 2 {
		if err := app.RestartApp(); err != nil {
			t.Fatal(err)
		}
	}
	if len(started) != 2 || !slices.Equal(started[1], []string{"--factory-reset"}) {
		t.Fatalf("after one failure and two requests: %v", started)
	}
}
