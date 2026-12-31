package main

import (
	"errors"
	"testing"
)

func TestNativeDialogGateIgnoresASecondDialogWhileOneIsOpen(t *testing.T) {
	var gate nativeDialogGate

	path, err := gate.open(func() (string, error) {
		second, secondErr := gate.open(func() (string, error) {
			t.Error("a second dialog was shown")
			return "second", nil
		})
		if second != "" || secondErr != nil {
			t.Errorf("second dialog = %q, %v; want a cancelled result", second, secondErr)
		}
		return "first", nil
	})

	if path != "first" || err != nil {
		t.Fatalf("first dialog = %q, %v", path, err)
	}
}

func TestNativeDialogGateReopensAfterAFailure(t *testing.T) {
	var gate nativeDialogGate
	failure := errors.New("dialog failed")

	if _, err := gate.open(func() (string, error) { return "", failure }); !errors.Is(err, failure) {
		t.Fatalf("err = %v, want %v", err, failure)
	}
	if path, _ := gate.open(func() (string, error) { return "next", nil }); path != "next" {
		t.Fatalf("path = %q, want the next dialog to open", path)
	}
}
