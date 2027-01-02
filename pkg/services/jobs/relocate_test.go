package jobs

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func contentOf(t *testing.T, path string) string {
	t.Helper()
	content, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return ""
	}
	if err != nil {
		t.Fatal(err)
	}
	return string(content)
}

func TestRelocate(t *testing.T) {
	noProgress := func(int64) {}
	for name, move := range map[string]func(from, to string) error{
		"on one drive": func(from, to string) error { return Relocate(context.Background(), from, to, noProgress) },
		"to another":   func(from, to string) error { return copyAcross(context.Background(), from, to, noProgress) },
	} {
		t.Run(name, func(t *testing.T) {
			folder := t.TempDir()
			from, to := filepath.Join(folder, "from.var"), filepath.Join(folder, "to.var")
			write := func(path, content string) {
				if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
					t.Fatal(err)
				}
			}

			write(from, "mine")
			write(to, "theirs")
			if err := move(from, to); TroubleOf(err) != Taken {
				t.Errorf("a taken name: %v", err)
			}
			if contentOf(t, from) != "mine" || contentOf(t, to) != "theirs" {
				t.Error("a taken name changed a file")
			}

			if err := os.Remove(to); err != nil {
				t.Fatal(err)
			}
			held, err := os.Open(from)
			if err != nil {
				t.Fatal(err)
			}
			err = move(from, to)
			held.Close()
			if TroubleOf(err) != Busy {
				t.Errorf("a file in use: %v", err)
			}
			if contentOf(t, from) != "mine" || contentOf(t, to) != "" {
				t.Error("a file in use is not where it was")
			}

			if err := move(from, to); err != nil {
				t.Fatal(err)
			}
			if contentOf(t, from) != "" || contentOf(t, to) != "mine" {
				t.Error("the file did not arrive")
			}
		})
	}
}

func TestRelocateToAnotherDriveCanBeStopped(t *testing.T) {
	folder := t.TempDir()
	from := filepath.Join(folder, "from.var")
	if err := os.WriteFile(from, []byte("mine"), 0o644); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := copyAcross(ctx, from, filepath.Join(folder, "to.var"), func(int64) {}); !errors.Is(err, context.Canceled) {
		t.Errorf("got %v", err)
	}
	if left, err := os.ReadDir(folder); err != nil || len(left) != 1 || contentOf(t, from) != "mine" {
		t.Errorf("left over: %v, %v", left, err)
	}
}
