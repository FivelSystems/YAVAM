package jobs

import (
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"
)

const waitLimit = 5 * time.Second

func quick(name string, err error) Item {
	return Item{Name: name, Size: 1, Run: func(context.Context, func(int64)) error { return err }}
}

// blocking is an item that runs until it is released or stopped.
func blocking(name string) (item Item, started chan struct{}, release chan struct{}) {
	started, release = make(chan struct{}, 8), make(chan struct{})
	return Item{Name: name, Size: 1, Run: func(ctx context.Context, _ func(int64)) error {
		started <- struct{}{}
		select {
		case <-release:
			return nil
		case <-ctx.Done():
			return ctx.Err()
		}
	}}, started, release
}

func waitFor(t *testing.T, q *Queue, owner, id string, state State) Status {
	t.Helper()
	deadline := time.Now().Add(waitLimit)
	for time.Now().Before(deadline) {
		for _, status := range q.List(owner) {
			if status.ID == id && status.State == state {
				return status
			}
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatalf("job %s did not reach %q: %+v", id, state, q.List(owner))
	return Status{}
}

func TestJobsOfOneLaneWaitForEachOther(t *testing.T) {
	q := NewQueue(nil)
	slow, started, release := blocking("slow")
	first := q.Start(Plan{Lane: Disk, Items: []Item{slow}})
	<-started
	second := q.Start(Plan{Lane: Disk, Items: []Item{quick("next", nil)}})
	beside := q.Start(Plan{Lane: Online, Items: []Item{quick("download", nil)}})

	waitFor(t, q, Host, beside, Ended)
	waitFor(t, q, Host, second, Waiting)
	close(release)
	waitFor(t, q, Host, first, Ended)
	waitFor(t, q, Host, second, Ended)
}

func TestIdleRefusesWhileAnyDeviceIsWorking(t *testing.T) {
	q := NewQueue(nil)
	slow, started, release := blocking("slow")
	id := q.Start(Plan{Owner: "phone", Lane: Disk, Items: []Item{slow}})
	<-started
	if err := q.Idle(); !errors.Is(err, ErrWorking) {
		t.Errorf("while working: %v", err)
	}
	close(release)
	waitFor(t, q, "phone", id, Ended)
	if err := q.Idle(); err != nil {
		t.Errorf("afterwards: %v", err)
	}
}

func TestFailuresAreListedAndContinueDoesOnlyTheRest(t *testing.T) {
	q := NewQueue(nil)
	runs := map[string]int{}
	var isFixed bool
	count := func(name string, fails bool) Item {
		return Item{Name: name, Size: 1, Run: func(context.Context, func(int64)) error {
			runs[name]++
			if fails && !isFixed {
				return os.ErrNotExist
			}
			return nil
		}}
	}
	id := q.Start(Plan{Lane: Disk, Items: []Item{count("a", false), count("b", true), count("c", false)}})
	status := waitFor(t, q, Host, id, Ended)
	if status.Finished != 2 || len(status.Failures) != 1 || status.Failures[0].Trouble != Gone {
		t.Fatalf("after the first run: %+v", status)
	}

	isFixed = true
	if err := q.Continue(Host, id); err != nil {
		t.Fatal(err)
	}
	status = waitFor(t, q, Host, id, Ended)
	if status.Finished != 3 || len(status.Failures) != 0 || status.BytesDone != 3 {
		t.Fatalf("after continuing: %+v", status)
	}
	if runs["a"] != 1 || runs["b"] != 2 || runs["c"] != 1 {
		t.Errorf("finished items ran again: %v", runs)
	}
}

func TestAFullDiskEndsTheJob(t *testing.T) {
	q := NewQueue(nil)
	id := q.Start(Plan{Lane: Disk, Items: []Item{quick("a", errorDiskFull), quick("b", nil)}})
	status := waitFor(t, q, Host, id, Ended)
	if status.Finished != 0 || len(status.Failures) != 1 || status.Failures[0].Trouble != Full {
		t.Fatalf("got %+v", status)
	}
}

func TestStoppedJobReportsWhatItFinished(t *testing.T) {
	q := NewQueue(nil)
	slow, started, _ := blocking("slow")
	var finished []Item
	id := q.Start(Plan{Lane: Disk, Items: []Item{quick("a", nil), slow}, OnEnd: func(items []Item) { finished = items }})
	<-started
	if err := q.Stop(Host, id); err != nil {
		t.Fatal(err)
	}
	status := waitFor(t, q, Host, id, Ended)
	if !status.IsStopped || status.Finished != 1 || len(status.Failures) != 0 {
		t.Fatalf("got %+v", status)
	}
	if len(finished) != 1 || finished[0].Name != "a" {
		t.Errorf("finished = %v", finished)
	}
}

func TestJobsBelongToWhoeverStartedThem(t *testing.T) {
	q := NewQueue(nil)
	slow, started, release := blocking("slow")
	id := q.Start(Plan{Owner: "phone", Lane: Disk, Items: []Item{slow}})
	<-started
	if len(q.List("tablet")) != 0 || len(q.List(Host)) != 0 {
		t.Error("others see the job")
	}
	if err := q.Stop("tablet", id); !errors.Is(err, ErrNoJob) {
		t.Errorf("another device stopped the job: %v", err)
	}
	if len(q.Unfinished()) != 1 {
		t.Error("closing YAVAM must know about the jobs of everyone")
	}
	close(release)
	waitFor(t, q, "phone", id, Ended)
}

func TestLibraryIsInUseOnlyWhileTheJobLasts(t *testing.T) {
	q := NewQueue(nil)
	slow, started, release := blocking("slow")
	id := q.Start(Plan{Lane: Disk, Items: []Item{slow}, Targets: []string{`C:\Main`}})
	<-started
	if !q.Uses(`c:\main`) || q.Uses(`C:\Other`) {
		t.Error("wrong library in use")
	}
	close(release)
	waitFor(t, q, Host, id, Ended)
	if q.Uses(`C:\Main`) {
		t.Error("the library is still in use after the job")
	}
}

func TestCloseWaitsAndStartsNothingNew(t *testing.T) {
	q := NewQueue(nil)
	slow, started, _ := blocking("slow")
	q.Start(Plan{Lane: Disk, Items: []Item{slow}})
	<-started
	waiting := q.Start(Plan{Lane: Disk, Items: []Item{quick("later", nil)}})
	q.Close()
	waitFor(t, q, Host, waiting, Waiting)
}

func TestOnlyTheNewestEndedJobsAreKept(t *testing.T) {
	q := NewQueue(nil)
	for range maxEndedKept + 5 {
		id := q.Start(Plan{Lane: Disk, Items: []Item{quick("a", nil)}})
		waitFor(t, q, Host, id, Ended)
	}
	if got := len(q.List(Host)); got > maxEndedKept+1 {
		t.Errorf("%d jobs kept", got)
	}
}

func onlyFilesIn(t *testing.T, dir string, want ...string) {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != len(want) {
		t.Fatalf("files in %s: %v, want %v", dir, entries, want)
	}
	for i, entry := range entries {
		if entry.Name() != want[i] {
			t.Errorf("got %s, want %s", entry.Name(), want[i])
		}
	}
}

func TestCopyFileNeverReplacesAndLeavesNoPart(t *testing.T) {
	source := filepath.Join(t.TempDir(), "a.var")
	if err := os.WriteFile(source, []byte("new"), 0o600); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	target := filepath.Join(dir, "a.var")
	if err := CopyFile(context.Background(), source, target, func(int64) {}); err != nil {
		t.Fatal(err)
	}
	onlyFilesIn(t, dir, "a.var")

	if err := os.WriteFile(target, []byte("old"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := CopyFile(context.Background(), source, target, func(int64) {}); TroubleOf(err) != Taken {
		t.Fatalf("got %v, want taken", err)
	}
	if err := MoveWithoutReplacing(source, target); TroubleOf(err) != Taken {
		t.Fatalf("move: got %v, want taken", err)
	}
	if content, _ := os.ReadFile(target); string(content) != "old" {
		t.Error("the file was replaced")
	}
}

func TestStoppedOrFailedWriteLeavesNothing(t *testing.T) {
	dir := t.TempDir()
	source := filepath.Join(t.TempDir(), "a.var")
	if err := os.WriteFile(source, []byte("data"), 0o600); err != nil {
		t.Fatal(err)
	}
	stopped, stop := context.WithCancel(context.Background())
	stop()
	if err := CopyFile(stopped, source, filepath.Join(dir, "a.var"), func(int64) {}); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v", err)
	}
	broken := errors.New("broken")
	err := WriteWhole(filepath.Join(dir, "b.zip"), func(file io.Writer) error {
		_, _ = file.Write([]byte("half"))
		return broken
	})
	if !errors.Is(err, broken) {
		t.Fatalf("got %v", err)
	}
	onlyFilesIn(t, dir)
}

func TestFileOpenElsewhereIsBusy(t *testing.T) {
	path := filepath.Join(t.TempDir(), "a.var")
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	if err := MoveWithoutReplacing(path, path+".disabled"); TroubleOf(err) != Busy {
		t.Fatalf("got %v, want busy", err)
	}
}
