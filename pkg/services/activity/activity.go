// Package activity remembers what other devices did through the web server, for
// the person who runs it. Technical messages belong in the log file instead.
package activity

import (
	"encoding/json"
	"errors"
	"io/fs"
	"log"
	"os"
	"slices"
	"sync"
	"time"

	"yavam/pkg/utils"
)

type Kind string

const (
	Paired        Kind = "paired"
	SignedIn      Kind = "signed-in"
	Disconnected  Kind = "disconnected"
	WrongPassword Kind = "wrong-password"
	WrongCode     Kind = "wrong-code"
	Refused       Kind = "refused"
	Enabled       Kind = "enabled"
	Disabled      Kind = "disabled"
	Deleted       Kind = "deleted"
	Installed     Kind = "installed"
	Downloaded    Kind = "downloaded"
)

var (
	failures = []Kind{WrongPassword, WrongCode, Refused}
	kinds    = append([]Kind{Paired, SignedIn, Disconnected, Enabled, Disabled, Deleted, Installed, Downloaded}, failures...)
)

const (
	maxEntries      = 200
	maxFailures     = 50 // strangers can cause these at will, so they get a limited share
	groupWindow     = 10 * time.Minute
	writeDelay      = time.Second
	filePermissions = 0o600
)

// Entry is one line of the journal. Device is the name the device gave itself,
// so it is not proof of who it is.
type Entry struct {
	At      time.Time `json:"at"`
	Kind    Kind      `json:"kind"`
	Device  string    `json:"device"`
	Address string    `json:"address"`
	Package string    `json:"package,omitempty"`
	// Times counts repetitions; for package changes, the packages.
	Times int `json:"times"`
}

// Journal keeps the newest entries in a file. A nil Journal ignores records.
type Journal struct {
	writing  sync.Mutex // held while writing, so that requests never wait for the disk
	mu       sync.Mutex
	path     string
	now      func() time.Time
	onChange func()
	entries  []Entry // newest first
	pending  *time.Timer
}

// Open reads the journal at path. An unreadable one starts empty, since it must
// never keep YAVAM from starting. onChange runs after changes were saved.
func Open(path string, now func() time.Time, onChange func()) *Journal {
	journal := &Journal{path: path, now: now, onChange: onChange}
	data, err := os.ReadFile(path)
	if err == nil {
		err = json.Unmarshal(data, &journal.entries)
	}
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		log.Printf("[Activity] Starting with an empty list: %v", err)
		journal.entries = nil
	}
	// The file may come from a backup, so it is not trusted.
	journal.entries = slices.DeleteFunc(journal.entries, func(entry Entry) bool { return !slices.Contains(kinds, entry.Kind) })
	journal.trim()
	return journal
}

// Record adds an entry, or counts it into a recent one that says the same.
func (j *Journal) Record(entry Entry) {
	if j == nil {
		return
	}
	entry.At = j.now()
	entry.Times = 1
	entry.Device = utils.PrintableText(entry.Device)
	entry.Package = utils.PrintableText(entry.Package)

	j.mu.Lock()
	defer j.mu.Unlock()
	if same := j.recentLike(entry); same >= 0 {
		entry.Times += j.entries[same].Times
		j.entries = slices.Delete(j.entries, same, same+1)
	}
	j.entries = slices.Insert(j.entries, 0, entry)
	j.trim()
	if j.pending == nil {
		j.pending = time.AfterFunc(writeDelay, j.Flush)
	}
}

func (j *Journal) trim() {
	failuresKept := 0
	j.entries = slices.DeleteFunc(j.entries, func(entry Entry) bool {
		if !entry.Kind.isFailure() {
			return false
		}
		failuresKept++
		return failuresKept > maxFailures
	})
	if len(j.entries) > maxEntries {
		j.entries = j.entries[:maxEntries]
	}
}

// recentLike finds the entry to count a new one into. A failed attempt joins any
// recent one from its address, whatever name it gives. Other entries join only
// the newest one that is not a failure.
func (j *Journal) recentLike(entry Entry) int {
	for index, earlier := range j.entries {
		if entry.At.Sub(earlier.At) > groupWindow {
			return -1
		}
		isSame := earlier.Kind == entry.Kind && earlier.Address == entry.Address
		switch {
		case entry.Kind.isFailure():
			if isSame {
				return index
			}
		case !earlier.Kind.isFailure():
			if isSame && earlier.Device == entry.Device {
				return index
			}
			return -1
		}
	}
	return -1
}

func (k Kind) isFailure() bool {
	return slices.Contains(failures, k)
}

// Entries returns the journal, newest first.
func (j *Journal) Entries() []Entry {
	if j == nil {
		return []Entry{}
	}
	j.mu.Lock()
	defer j.mu.Unlock()
	return append([]Entry{}, j.entries...)
}

// Flush saves changes that are still waiting to be written.
func (j *Journal) Flush() {
	if j == nil {
		return
	}
	if j.save() && j.onChange != nil {
		j.onChange()
	}
}

func (j *Journal) save() bool {
	j.writing.Lock()
	defer j.writing.Unlock()

	j.mu.Lock()
	if j.pending == nil {
		j.mu.Unlock()
		return false
	}
	j.pending.Stop()
	j.pending = nil
	data, err := json.Marshal(j.entries)
	j.mu.Unlock()

	if err == nil {
		err = j.write(data)
	}
	if err != nil {
		log.Printf("[Activity] Could not save the list: %v", err)
	}
	return true
}

func (j *Journal) write(data []byte) error {
	temporary := j.path + ".tmp"
	if err := os.WriteFile(temporary, data, filePermissions); err != nil {
		return err
	}
	return os.Rename(temporary, j.path)
}
