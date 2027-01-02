package ownfiles

import (
	"crypto/sha256"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"syscall"
	"testing"
	"time"

	"yavam/pkg/database"
)

func TestFindReferences(t *testing.T) {
	long := strings.Repeat("x", readChunk-20)
	cases := map[string]struct {
		text string
		want []string
	}{
		"every form of version":  {`{"a":"Some One.Hair Long.3:/Custom/h.vam","b":"B.Skin.latest:/x","c":"C.Look.min12:/x"}`, []string{"b.skin.latest", "c.look.min12", "some one.hair long.3"}},
		"named twice":            {`"A.B.1:/x" "a.b.1:/y"`, []string{"a.b.1"}},
		"not a package":          {`"http://a.b.1/x" "SELF:/x" "A.B:/x" "A.B.new:/x" "A.B.:/x" ".B.1:/x" "A..1:/x" "A.B.min:/x"`, []string{}},
		"escaped inside a value": {`"{\"id\":\"A.B.2:/x\"}"`, []string{"a.b.2"}},
		"in a list":              {`"A.B.1:/x,C.D.2:/y;E.F.3:/z"`, []string{"a.b.1", "c.d.2", "e.f.3", "x,c.d.2", "y;e.f.3"}},
		"cut off file":           {`{"id":"A.B.1:/x","broken`, []string{"a.b.1"}},
		"across two chunks":      {`"` + long + `" "Creator.Package.Name.77:/x"`, []string{"creator.package.name.77"}},
		"nothing in it":          {``, []string{}},
	}
	for shift := range 60 {
		cases[fmt.Sprint("chunk border ", shift)] = struct {
			text string
			want []string
		}{`"` + strings.Repeat("y", maxReference+readChunk-30+shift) + `" "Creator.Package.77:/x"`, []string{"creator.package.77"}}
	}
	for name, c := range cases {
		if got, err := findReferences(strings.NewReader(c.text)); err != nil || !slices.Equal(got, c.want) {
			t.Errorf("%s: got %v, %v", name, got, err)
		}
	}
}

func TestGameOf(t *testing.T) {
	for library, want := range map[string]string{
		`D:\Game\AddonPackages`: `D:\Game`, `D:\Game\addonpackages\looks\`: `D:\Game`, `D:\Archive`: "", `D:\`: "",
	} {
		if got := GameOf(library); got != want {
			t.Errorf("%s: %q", library, got)
		}
	}
	if !IsLoadedBy(`D:\Game\AddonPackages\x\A.B.1.var`, `d:\game`) || IsLoadedBy(`D:\Game\Other\A.B.1.var`, `D:\Game`) {
		t.Error("the game loads only from AddonPackages")
	}
}

func TestDescribe(t *testing.T) {
	for path, want := range map[string][3]string{
		`Saves\scene\drafts\Evening.json`:                {"Evening", "scene", "Saves/scene/drafts"},
		`Custom\Atom\Person\Appearance\Preset_Ada.vap`:   {"Ada", "look", "Custom/Atom/Person/Appearance"},
		`Custom\Atom\Person\Pose\Preset_Leaning.old.vap`: {"Leaning.old", "pose", "Custom/Atom/Person/Pose"},
		`Custom\Scripts\settings.json`:                   {"settings", "file", "Custom/Scripts"},
	} {
		if name, kind, folder := Describe(path); [3]string{name, kind, folder} != want {
			t.Errorf("%s: %q %q %q", path, name, kind, folder)
		}
	}
}

func write(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

func openStore(t *testing.T) *database.DB {
	t.Helper()
	db, err := database.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}

// readNow waits until the folders were read once more.
func readNow(s *Service, libraries ...string) Snapshot {
	s.ReadNow(libraries)
	return s.Snapshot(libraries)
}

func usesIn(snapshot Snapshot) []string {
	uses := []string{}
	for _, file := range snapshot.Files {
		name, _, _ := Describe(file.RelPath)
		uses = append(uses, filepath.Base(file.Game)+"/"+name+": "+strings.Join(file.Uses, ","))
	}
	return uses
}

func expectUses(t *testing.T, label string, snapshot Snapshot, state State, want ...string) {
	t.Helper()
	if got := usesIn(snapshot); snapshot.State != state || !slices.Equal(got, want) {
		t.Errorf("%s: %s, %q", label, snapshot.State, got)
	}
}

func fingerprint(t *testing.T, folder string) string {
	t.Helper()
	sum := sha256.New()
	err := filepath.WalkDir(folder, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		// Windows updates what a folder lists about its files with a delay.
		info, err := os.Lstat(path)
		if err != nil {
			return err
		}
		fmt.Fprintln(sum, path, info.Size(), info.ModTime().UnixNano(), info.Mode())
		if !entry.IsDir() {
			content, err := os.ReadFile(path)
			if err != nil {
				return err
			}
			sum.Write(content)
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return fmt.Sprintf("%x", sum.Sum(nil))
}

func TestReadsOnlyWhatChanged(t *testing.T) {
	root := t.TempDir()
	first, second := filepath.Join(root, "First"), filepath.Join(root, "Second")
	libraries := []string{filepath.Join(first, "AddonPackages"), filepath.Join(second, "AddonPackages", "looks"), filepath.Join(root, "Archive")}
	evening := filepath.Join(first, "Saves", "scene", "Evening.json")
	write(t, evening, `"A.Hair.3:/x"`)
	write(t, filepath.Join(first, "Saves", "scene", "Plain.json"), `{}`)
	write(t, filepath.Join(first, "Custom", "notes.txt"), `"A.Ignored.1:/x"`)
	write(t, filepath.Join(second, "Custom", "Atom", "Person", "Hair", "Preset_Braid.vap"), `"B.Braid.latest:/x"`)
	before := fingerprint(t, root)

	store, changes := openStore(t), 0
	service := NewService(store, func() { changes++ })
	defer service.Close()
	if state := service.Snapshot(libraries).State; state != Reading {
		t.Errorf("before the first pass: %s", state)
	}
	service.passes.Wait()
	all := []string{"First/Evening: a.hair.3", "Second/Braid: b.braid.latest"}
	expectUses(t, "first pass", readNow(service, libraries...), Done, all...)
	if fingerprint(t, root) != before {
		t.Error("reading changed something in the folders")
	}
	if changes != 1 {
		t.Errorf("told %d times about one change", changes)
	}

	// The same size and date means that the file is not opened again.
	info, _ := os.Stat(evening)
	write(t, evening, `"A.Hair.4:/x"`)
	os.Chtimes(evening, info.ModTime(), info.ModTime())
	restarted := NewService(store, nil)
	defer restarted.Close()
	expectUses(t, "unchanged", readNow(restarted, libraries...), Done, all...)
	os.Chtimes(evening, time.Now(), info.ModTime().Add(time.Minute))
	expectUses(t, "changed", readNow(restarted, libraries...), Done, "First/Evening: a.hair.4", all[1])
	os.Remove(evening)
	expectUses(t, "deleted", readNow(restarted, libraries...), Done, all[1])

	if err := os.Rename(second, second+" unplugged"); err != nil {
		t.Fatal(err)
	}
	expectUses(t, "not reachable", readNow(restarted, libraries...), Done, all[1])
	expectUses(t, "no longer a library", readNow(restarted, libraries[0]), Done)
	expectUses(t, "no game", readNow(restarted, libraries[2]), Off)
}

func TestNamesWhatCannotBeRead(t *testing.T) {
	root := t.TempDir()
	library, scene := filepath.Join(root, "AddonPackages"), filepath.Join(root, "Saves", "scene", "Evening.json")
	write(t, scene, `"A.Hair.3:/x"`)
	service := NewService(openStore(t), nil)
	defer service.Close()

	name, err := syscall.UTF16PtrFromString(scene)
	if err != nil {
		t.Fatal(err)
	}
	const sharedWithNobody = 0
	held, err := syscall.CreateFile(name, syscall.GENERIC_READ, sharedWithNobody, nil, syscall.OPEN_EXISTING, 0, 0)
	if err != nil {
		t.Fatal(err)
	}
	service.ReadNow([]string{library})
	folders, err := service.Folders([]string{library})
	syscall.CloseHandle(held)
	want := Unread{Name: "Evening", Kind: "scene", Folder: "Saves/scene", Reason: InUse}
	if err != nil || len(folders) != 1 || folders[0].State != Partial || folders[0].UnreadCount != 1 || folders[0].Unread[0] != want {
		t.Errorf("%+v, %v", folders, err)
	}

	service.ReadNow([]string{library})
	if folders, err := service.Folders([]string{library}); err != nil || folders[0].State != Done || folders[0].UnreadCount != 0 || folders[0].Files != 1 {
		t.Errorf("once it is free: %+v, %v", folders, err)
	}
}

func TestNamesOf(t *testing.T) {
	names := NamesOf([]string{`D:\One\VaM`, `E:\Two\vam`, `D:\Backup`})
	if names[`D:\One\VaM`] != "One / VaM" || names[`E:\Two\vam`] != "Two / vam" || names[`D:\Backup`] != "Backup" {
		t.Errorf("%q", names)
	}
}

func TestWhatCannotBeReadIsNotCalledUnused(t *testing.T) {
	root := t.TempDir()
	library, scene := filepath.Join(root, "AddonPackages"), filepath.Join(root, "Saves", "scene", "Evening.json")
	write(t, scene, `"A.Hair.3:/x"`)
	service := NewService(openStore(t), nil)
	defer service.Close()
	name := filepath.Base(root) + "/Evening: a.hair.3"
	expectUses(t, "readable", readNow(service, library), Done, name)

	elsewhere := filepath.Join(t.TempDir(), "gone")
	if err := os.Symlink(elsewhere, filepath.Join(root, "Custom")); err != nil {
		t.Skipf("links are not available: %v", err)
	}
	expectUses(t, "a link that leads nowhere", readNow(service, library), Partial, name)
	write(t, filepath.Join(elsewhere, "Hair", "Curls.vap"), `"B.Curls.1:/x"`)
	if err := os.Symlink(elsewhere, filepath.Join(elsewhere, "again")); err != nil {
		t.Fatal(err)
	}
	expectUses(t, "a linked folder, with a circle", readNow(service, library), Done, filepath.Base(root)+"/Curls: b.curls.1", name)
}
