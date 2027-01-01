package activity

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"
)

type clock struct{ now time.Time }

func (c *clock) read() time.Time { return c.now }

func open(t *testing.T) (*Journal, *clock, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "activity.json")
	time := &clock{time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)}
	return Open(path, time.read, nil), time, path
}

func TestEntriesSurviveARestart(t *testing.T) {
	journal, clock, path := open(t)
	journal.Record(Entry{Kind: Paired, Device: "Tablet"})
	journal.Record(Entry{Kind: Deleted, Device: "Tablet", Package: "A.B.1"})
	journal.Flush()

	entries := Open(path, clock.read, nil).Entries()
	if len(entries) != 2 || entries[0].Package != "A.B.1" || entries[1].Kind != Paired || !entries[1].At.Equal(clock.now) {
		t.Errorf("unexpected entries: %+v", entries)
	}
}

func TestFailuresFromOneAddressAreCountedWhateverNameTheyGive(t *testing.T) {
	journal, _, _ := open(t)
	journal.Record(Entry{Kind: SignedIn, Device: "Phone", Address: "192.0.2.1"})
	for attempt := range maxEntries * 2 {
		kind := WrongPassword
		if attempt%2 == 0 {
			kind = WrongCode
		}
		journal.Record(Entry{Kind: kind, Device: fmt.Sprint("name ", attempt), Address: "192.0.2.9"})
	}

	entries := journal.Entries()
	if len(entries) != 3 || entries[0].Times != maxEntries || entries[2].Kind != SignedIn {
		t.Errorf("unexpected entries: %+v", entries)
	}
}

func TestPackageChangesAreCountedOnlyInARow(t *testing.T) {
	journal, clock, _ := open(t)
	change := func(kind Kind) { journal.Record(Entry{Kind: kind, Device: "Phone", Package: "A.B.1"}) }
	change(Disabled)
	change(Disabled)
	change(Enabled)
	change(Disabled)
	clock.now = clock.now.Add(groupWindow + time.Second)
	change(Disabled)

	var times []int
	for _, entry := range journal.Entries() {
		times = append(times, entry.Times)
	}
	if fmt.Sprint(times) != "[1 1 1 2]" {
		t.Errorf("counted %v", times)
	}
}

func TestStrangersCannotPushOutWhatDevicesDid(t *testing.T) {
	journal, _, _ := open(t)
	journal.Record(Entry{Kind: Disabled, Device: "Phone", Package: "A.B.1"})
	for address := range maxEntries * 2 {
		journal.Record(Entry{Kind: Refused, Address: fmt.Sprint(address)})
	}
	journal.Record(Entry{Kind: Disabled, Device: "Phone", Package: "A.B.2"})

	entries := journal.Entries()
	if len(entries) != maxFailures+1 || entries[0].Kind != Disabled || entries[0].Times != 2 {
		t.Errorf("kept %d, newest %+v", len(entries), entries[0])
	}
}

func TestUnknownKindsInTheFileAreDropped(t *testing.T) {
	_, clock, path := open(t)
	if err := os.WriteFile(path, []byte(`[{"kind":"other"},{"kind":"paired","device":"Tablet"}]`), 0o600); err != nil {
		t.Fatal(err)
	}
	if entries := Open(path, clock.read, nil).Entries(); len(entries) != 1 || entries[0].Device != "Tablet" {
		t.Errorf("unexpected entries: %+v", entries)
	}
}

func TestKeepsTheNewestEntries(t *testing.T) {
	journal, _, _ := open(t)
	for device := range maxEntries + 5 {
		journal.Record(Entry{Kind: SignedIn, Device: fmt.Sprint(device)})
	}
	entries := journal.Entries()
	if len(entries) != maxEntries || entries[0].Device != fmt.Sprint(maxEntries+4) {
		t.Errorf("kept %d, newest %q", len(entries), entries[0].Device)
	}
}

func TestADamagedFileStartsEmpty(t *testing.T) {
	_, clock, path := open(t)
	if err := os.WriteFile(path, []byte("{broken"), 0o600); err != nil {
		t.Fatal(err)
	}
	if entries := Open(path, clock.read, nil).Entries(); len(entries) != 0 {
		t.Errorf("unexpected entries: %+v", entries)
	}
}

func TestNamesCannotCarryControlCharacters(t *testing.T) {
	journal, _, _ := open(t)
	journal.Record(Entry{Kind: SignedIn, Device: "Ph\u202eone\n"})
	if device := journal.Entries()[0].Device; device != "Phone" {
		t.Errorf("stored %q", device)
	}
}

func TestANilJournalIgnoresRecords(t *testing.T) {
	var journal *Journal
	journal.Record(Entry{Kind: SignedIn})
	journal.Flush()
	if journal.Entries() == nil {
		t.Error("entries must be an empty list")
	}
}
