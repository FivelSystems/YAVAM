package gamefolder

import (
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
)

// disk makes folders, and files for names with an extension, below a new folder.
func disk(t *testing.T, paths ...string) string {
	t.Helper()
	root := t.TempDir()
	for _, path := range paths {
		full := filepath.Join(root, path)
		folder := full
		if filepath.Ext(path) != "" {
			folder = filepath.Dir(full)
		}
		if err := os.MkdirAll(folder, 0o755); err != nil {
			t.Fatal(err)
		}
		if folder != full {
			if err := os.WriteFile(full, nil, 0o644); err != nil {
				t.Fatal(err)
			}
		}
	}
	return root
}

func everythingIn(t *testing.T, root string) []string {
	t.Helper()
	var found []string
	if err := filepath.WalkDir(root, func(path string, _ fs.DirEntry, err error) error {
		found = append(found, path)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	return found
}

func TestLook(t *testing.T) {
	root := disk(t,
		"one/Any name/VaM.exe", "one/Any name/AddonPackages/Creator", "one/Any name/Saves/scene", "one/Any name/Custom/Clothing", "one/Any name/Archive",
		"two/No program/AddonPackages", "two/No program/Saves", "two/No program/Custom",
		"bare/New game/VaM.exe",
		"many/First/VaM.exe", "many/First/AddonPackages", "many/Second/VaM.exe", "many/Second/AddonPackages",
		"deep/below/Game/VaM.exe",
		"old scenes/Custom", "old scenes/Saves",
		"VaM/A.Package.1.var", "AddonPackages/Creator", "Saves/scene",
		"fake/VaM.exe.txt",
	)
	named := filepath.Join("one", "Any name", "AddonPackages")
	before := everythingIn(t, root)
	for _, test := range []struct {
		folder     string
		kind       Kind
		isRefused  bool
		suggestion string
	}{
		{"one/Any name", Game, true, named},
		{"two/No program", Game, true, filepath.Join("two", "No program", "AddonPackages")},
		{"bare/New game", Game, true, ""},
		{"one", Above, true, named},
		{"bare", Above, true, ""},
		{"many", Above, true, ""},
		{"one/Any name/Saves", Content, true, named},
		{"one/Any name/Saves/scene", Content, true, named},
		{"one/Any name/Custom/Clothing", Content, true, named},
		{"one/Any name/AddonPackages", Fine, false, ""},
		{"one/Any name/AddonPackages/Creator", Fine, false, ""},
		{"one/Any name/Archive", Fine, false, ""},
		{"old scenes", Scenes, false, ""},
		{"deep", Fine, false, ""},
		{"VaM", Fine, false, ""},
		{"AddonPackages", Fine, false, ""},
		{"Saves/scene", Fine, false, ""},
		{"fake", Fine, false, ""},
		{"not there", Fine, false, ""},
	} {
		folder := filepath.Join(root, test.folder)
		want := Check{Kind: test.kind, IsRefused: test.isRefused}
		if test.suggestion != "" {
			want.Suggestion = filepath.Join(root, test.suggestion)
		}
		for _, spelling := range []string{folder, strings.ToUpper(folder), filepath.ToSlash(folder), folder + `\`, folder + "/", "  " + folder + " ", folder + `\.\`} {
			got := Look(spelling)
			hasMessage := got.Message != ""
			if got.Kind != want.Kind || got.IsRefused != want.IsRefused || !strings.EqualFold(got.Suggestion, want.Suggestion) || hasMessage == (test.kind == Fine) {
				t.Errorf("%q: %+v, want %+v", spelling, got, want)
			}
		}
		if (Refusal(folder) != nil) != test.isRefused {
			t.Errorf("%q: Refusal disagrees with Look", folder)
		}
	}
	if !slices.Equal(before, everythingIn(t, root)) {
		t.Error("something was written")
	}
}

func TestLookFollowsLinks(t *testing.T) {
	root := disk(t, "game/VaM.exe", "game/AddonPackages", "game/Saves", "archive", "elsewhere")
	for target, want := range map[string]Kind{"game": Game, "game/Saves": Content, "game/AddonPackages": Fine, "archive": Fine} {
		link := filepath.Join(root, "elsewhere", filepath.Base(target))
		if err := linkFolder(filepath.Join(root, target), link); err != nil {
			t.Skipf("links cannot be made here: %v", err)
		}
		if got := Look(link); got.Kind != want {
			t.Errorf("a link to %s: %+v", target, got)
		}
		if err := os.Remove(link); err != nil {
			t.Fatal(err)
		}
	}
}

// linkFolder makes a junction on Windows, which needs no special rights.
func linkFolder(target, link string) error {
	if runtime.GOOS != "windows" {
		return os.Symlink(target, link)
	}
	return exec.Command("cmd", "/c", "mklink", "/J", link, target).Run()
}

func TestWholeDrives(t *testing.T) {
	drive := windowsDrive()
	if drive == "" {
		t.Skip("not on Windows")
	}
	for _, spelling := range []string{drive + `\`, strings.ToLower(drive) + "/"} {
		// A game right on the drive refuses it for that reason.
		if got := Look(spelling); !got.IsRefused || got.Kind != WindowsDrive && got.Kind != Above {
			t.Errorf("%s: %+v", spelling, got)
		}
	}
	if got := Look(filepath.Join(drive+`\`, "Windows")); got.IsRefused {
		t.Errorf("a folder on the drive: %+v", got)
	}
	for path, want := range map[string]bool{`D:\`: true, `D:\a`: false, `\\server\share\`: false} {
		if got := isWholeDrive(path); got != want {
			t.Errorf("%s: %v", path, got)
		}
	}
}
