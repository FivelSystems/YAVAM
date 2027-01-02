package actions

import (
	"encoding/json"
	"strings"
	"testing"

	"yavam/pkg/models"
	"yavam/pkg/services/ownfiles"
)

const (
	gameOne, gameTwo = `C:\One`, `C:\Two`
	inOne            = gameOne + `\AddonPackages`
	inTwo            = gameTwo + `\AddonPackages`
)

func ownScene(game string, uses ...string) ownfiles.File {
	return ownfiles.File{Game: game, RelPath: `Saves\scene\Secret Evening.json`, Uses: uses}
}

func withOwnFiles(libraries []Library, state ownfiles.State, files ...ownfiles.File) *Catalog {
	catalog := NewCatalog(libraries, nil)
	catalog.AddOwnFiles(ownfiles.Snapshot{State: state, Files: files}, true)
	return catalog
}

func TestWhichCopyProtectsWhichGame(t *testing.T) {
	hair, newer := file{name: "A.Hair.3"}, file{name: "A.Hair.4"}
	latest, exact := ownScene(gameOne, "a.hair.latest"), ownScene(gameOne, "a.hair.3")
	off := func(f file) file { f.disabled = true; return f }
	loose := ownfiles.File{Game: `D:\Backup`, IsLoose: true, RelPath: `Saves\scene\Old.json`, Uses: []string{"a.hair.latest"}}
	broken := func(f file) file { f.corrupt = true; return f }
	cases := map[string]struct {
		libraries []Library
		file      ownfiles.File
		mode      Mode
		paths     []string
		want      string // here, away, or nothing
		spare     int
	}{
		"only copy in the game":                 {[]Library{libraryOf(inOne, hair)}, latest, Delete, in(inOne, "A.Hair.3.var"), "here", 0},
		"from the game, an archive has one":     {[]Library{libraryOf(inOne, hair), libraryOf(archive, hair)}, latest, Delete, in(inOne, "A.Hair.3.var"), "here", 1},
		"from the archive, the game has one":    {[]Library{libraryOf(inOne, hair), libraryOf(archive, hair)}, latest, Delete, in(archive, "A.Hair.3.var"), "", 0},
		"only copy in the archive":              {[]Library{libraryOf(inOne), libraryOf(archive, hair)}, latest, Delete, in(archive, "A.Hair.3.var"), "away", 0},
		"both go at once":                       {[]Library{libraryOf(inOne, hair), libraryOf(archive, hair)}, latest, Delete, append(in(inOne, "A.Hair.3.var"), in(archive, "A.Hair.3.var")...), "here", 0},
		"another game has one":                  {[]Library{libraryOf(inOne), libraryOf(inTwo, hair), libraryOf(archive, hair)}, latest, Delete, in(archive, "A.Hair.3.var"), "away", 1},
		"from a game that does not need it":     {[]Library{libraryOf(inOne, hair), libraryOf(inTwo, hair)}, latest, Delete, in(inTwo, "A.Hair.3.var"), "", 0},
		"the game keeps a disabled copy":        {[]Library{libraryOf(inOne, off(hair)), libraryOf(archive, hair)}, latest, Delete, in(archive, "A.Hair.3.var"), "", 0},
		"the game keeps a damaged copy":         {[]Library{libraryOf(inOne, broken(hair)), libraryOf(archive, hair)}, latest, Delete, in(archive, "A.Hair.3.var"), "away", 0},
		"a newer one stays":                     {[]Library{libraryOf(inOne, hair, newer)}, latest, Delete, in(inOne, "A.Hair.3.var"), "", 0},
		"only an older one stays":               {[]Library{libraryOf(inOne, hair, newer)}, latest, Delete, in(inOne, "A.Hair.4.var"), "here", 0},
		"exactly this version":                  {[]Library{libraryOf(inOne, hair, newer)}, exact, Delete, in(inOne, "A.Hair.3.var"), "here", 0},
		"another version than the exact one":    {[]Library{libraryOf(inOne, hair, newer)}, exact, Delete, in(inOne, "A.Hair.4.var"), "", 0},
		"at least this version":                 {[]Library{libraryOf(inOne, newer)}, ownScene(gameOne, "a.hair.min4"), Delete, in(inOne, "A.Hair.4.var"), "here", 0},
		"disabling in the game":                 {[]Library{libraryOf(inOne, hair)}, latest, Disable, in(inOne, "A.Hair.3.var"), "here", 0},
		"disabling in the archive":              {[]Library{libraryOf(inOne), libraryOf(archive, hair)}, latest, Disable, in(archive, "A.Hair.3.var"), "", 0},
		"disabling, a disabled copy stays":      {[]Library{libraryOf(inOne, hair, off(newer))}, latest, Disable, in(inOne, "A.Hair.3.var"), "here", 0},
		"disabling, an enabled copy stays":      {[]Library{libraryOf(inOne, hair, newer)}, latest, Disable, in(inOne, "A.Hair.3.var"), "", 0},
		"a copy in another folder of the game":  {[]Library{libraryOf(inOne, hair, file{name: "sub/A.Hair.3"})}, latest, Delete, in(inOne, "A.Hair.3.var"), "", 0},
		"something else with a similar name":    {[]Library{libraryOf(inOne, file{name: "A.Hairpin.3"})}, latest, Delete, in(inOne, "A.Hairpin.3.var"), "", 0},
		"outside any game, the last copy":       {[]Library{libraryOf(inOne, hair)}, loose, Delete, in(inOne, "A.Hair.3.var"), "away", 0},
		"outside any game, another library has": {[]Library{libraryOf(inOne, hair), libraryOf(archive, hair)}, loose, Delete, in(inOne, "A.Hair.3.var"), "", 0},
		"outside any game, disabling":           {[]Library{libraryOf(inOne, hair)}, loose, Disable, in(inOne, "A.Hair.3.var"), "", 0},
		"a damaged copy helps nobody by itself": {[]Library{libraryOf(inOne, broken(hair))}, latest, Delete, in(inOne, "A.Hair.3.var"), "", 0},
	}
	for name, c := range cases {
		catalog := withOwnFiles(c.libraries, ownfiles.Done, c.file)
		var targets []string
		for _, library := range c.libraries {
			targets = append(targets, library.Path)
		}
		request := Request{Mode: c.mode, Paths: c.paths, Targets: targets}
		for _, cp := range build(t, catalog, request).Rows[0].Copies {
			if cp.Path != c.paths[0] {
				continue
			}
			if isKept := cp.State == Skip && cp.Reason == UsedByOwnFiles; isKept != (c.want != "") || (cp.OwnUse != nil) != (c.want != "") {
				t.Errorf("%s: %s %s, %+v", name, cp.State, cp.Reason, cp.OwnUse)
			}
		}
		if c.want == "" {
			continue
		}
		request.IncludeUsed = true
		plan := build(t, catalog, request)
		for _, cp := range plan.Rows[0].Copies {
			if cp.Path == c.paths[0] && cp.State != Run {
				t.Errorf("%s: a warning must not block", name)
			}
		}
		if c.mode != Delete {
			continue
		}
		lost := plan.Removal.Own
		if (lost.Here != nil) != (c.want == "here") || (lost.Away != nil) != (c.want == "away") || len(lost.Spare) != c.spare {
			t.Errorf("%s: %+v", name, lost)
		}
	}
}

func TestSaysWhoHasAnotherCopy(t *testing.T) {
	hair := file{name: "A.Hair.3"}
	libraries := []Library{libraryOf(inOne, hair, file{name: "sub/A.Hair.3"}), libraryOf(archive, hair)}
	loose := ownfiles.File{Game: `D:\Backup`, IsLoose: true, RelPath: `Saves\scene\Old.json`, Uses: []string{"a.hair.3"}}
	files := []ownfiles.File{ownScene(gameOne, "a.hair.3"), loose}
	for path, by := range map[string]string{in(archive, "A.Hair.3.var")[0]: "own", in(inOne, "A.Hair.3.var")[0]: "twin"} {
		answer := withOwnFiles(libraries, ownfiles.Done, files...).OwnFilesUsing(path)
		if answer.Use != nil || len(answer.Covered) != 2 || answer.Covered[0] != (Covered{Game: "One", By: by}) || answer.Covered[1] != (Covered{Game: "Backup", By: "other"}) {
			t.Errorf("%s: %+v", path, answer)
		}
	}
	catalog := NewCatalog(libraries, nil)
	catalog.AddOwnFiles(ownfiles.Snapshot{State: ownfiles.Done, Files: files}, false)
	if answer := catalog.OwnFilesUsing(in(archive, "A.Hair.3.var")[0]); len(answer.Covered) != 1 || answer.Covered[0] != (Covered{By: "other"}) {
		t.Errorf("another device learns %+v", answer)
	}
}

func TestLinkedLibrariesAreOneCopy(t *testing.T) {
	hair := file{name: "A.Hair.3"}
	catalog := NewCatalog([]Library{libraryOf(inOne, hair), libraryOf(archive, hair)}, nil)
	catalog.AddOwnFiles(ownfiles.Snapshot{State: ownfiles.Done, Files: []ownfiles.File{ownScene(gameOne, "a.hair.3")}, RealPaths: map[string]string{strings.ToLower(archive): inOne}}, true)
	plan := build(t, catalog, Request{Mode: Delete, Paths: in(inOne, "A.Hair.3.var"), Targets: []string{inOne}, IncludeUsed: true})
	if own := plan.Removal.Own; own.Here == nil || len(own.Spare) != 0 {
		t.Errorf("%+v", own)
	}
}

func TestDependenciesStayUntilOwnFilesAreRead(t *testing.T) {
	libraries := []Library{libraryOf(inOne, file{name: "A.Look.1", needs: []string{"A.Skin.1", "A.Hair.3"}}, file{name: "A.Skin.1"}, file{name: "A.Hair.3"})}
	request := Request{Mode: Delete, Paths: in(inOne, "A.Look.1.var"), Targets: []string{inOne}, IncludeDependencies: true}
	scene := ownScene(gameOne, "a.hair.3")
	look := "AddonPackages/Look.1:run"
	expect(t, build(t, withOwnFiles(libraries, ownfiles.Done, scene), request), look, "AddonPackages/Skin.1:run", "AddonPackages/Hair.3:skip:own-files")
	for _, state := range []ownfiles.State{ownfiles.Reading, ownfiles.Partial} {
		plan := build(t, withOwnFiles(libraries, state, scene), request)
		expect(t, plan, look, "AddonPackages/Skin.1:skip:own-files-unread", "AddonPackages/Hair.3:skip:own-files")
		if plan.OwnFiles != state || plan.Removal.KeptForOthers != 1 || plan.Removal.KeptUnread != 1 {
			t.Errorf("%s: %+v", state, plan.Removal)
		}
	}
	expect(t, build(t, withOwnFiles(libraries, ownfiles.Off), request), look, "AddonPackages/Skin.1:run", "AddonPackages/Hair.3:run")
}

func TestCleanupLeavesWhatOwnFilesNeed(t *testing.T) {
	libraries := []Library{libraryOf(inOne, file{name: "A.Hair.3"}, file{name: "A.Hair.4"}, file{name: "A.Skin.1"}, file{name: "A.Skin.2"}, file{name: "A.Hat.1"}, file{name: "A.Coat.1"})}
	scene := ownScene(gameOne, "a.hair.3", "a.hat.latest")
	suggested := func(state ownfiles.State) map[string]FindingReason {
		found := make(map[string]FindingReason)
		for _, finding := range withOwnFiles(libraries, state, scene).FindCleanup(CleanupQuery{Library: inOne}) {
			name := strings.TrimSuffix(finding.Path[len(inOne)+1:], ".var")
			if found[name] = finding.Reason; finding.IsSuggested != (finding.Reason == NewerExists) {
				t.Errorf("%s: %+v", state, finding)
			}
		}
		return found
	}
	if found := suggested(ownfiles.Done); len(found) != 2 || found["A.Hair.3"] != AskedForByOwnFiles || found["A.Skin.1"] != NewerExists {
		t.Errorf("%v", found)
	}
	if found := suggested(ownfiles.Reading); found["A.Skin.1"] != OwnFilesNotRead {
		t.Errorf("while reading: %v", found)
	}

	catalog := withOwnFiles(libraries, ownfiles.Done, scene)
	for _, pkg := range catalog.Obtainable(inOne, func(string) bool { return true }) {
		if pkg.IsUsedByOwnFiles != (pkg.Name == "Hat") {
			t.Errorf("%s: %v", pkg.Name, pkg.IsUsedByOwnFiles)
		}
	}
	offer := NewOffer("A.Hat.1.var", 1, "", true)
	offer.Size = 10
	catalog.AddOffers([]Package{offer})
	hat := in(inOne, "A.Hat.1.var")
	request := Request{Mode: Delete, Paths: hat, Targets: []string{inOne}, Cleanup: map[string]models.CleanupKind{hat[0]: models.CleanupOnline}}
	expect(t, build(t, catalog, request), "AddonPackages/Hat.1:locked:own-files")
	request.Cleanup[hat[0]] = models.CleanupOnlineNeeded
	expect(t, build(t, catalog, request), "AddonPackages/Hat.1:run:own-files")
}

func TestOtherDevicesOnlyLearnThatOwnFilesUseIt(t *testing.T) {
	catalog := NewCatalog([]Library{libraryOf(inOne, file{name: "A.Hair.3"})}, nil)
	catalog.AddOwnFiles(ownfiles.Snapshot{State: ownfiles.Done, Files: []ownfiles.File{ownScene(gameOne, "a.hair.3"), {Game: gameOne, RelPath: `Saves\scene\Hidden.json`, Uses: []string{"a.hair.3"}}}}, false)
	plan := build(t, catalog, Request{Mode: Delete, Paths: in(inOne, "A.Hair.3.var"), Targets: []string{inOne}, IncludeUsed: true})
	for name, answer := range map[string]any{"plan": plan, "details": catalog.OwnFilesUsing(in(inOne, "A.Hair.3.var")[0])} {
		raw, err := json.Marshal(answer)
		if err != nil {
			t.Fatal(err)
		}
		text := string(raw)
		for _, secret := range []string{"Secret", "Evening", "Hidden", "scene", "Saves", `"count":2`, `"game"`} {
			if strings.Contains(text, secret) {
				t.Errorf("%s tells %q: %s", name, secret, text)
			}
		}
		if !strings.Contains(text, `{"files":[],"count":0}`) {
			t.Errorf("%s does not say that own files use it: %s", name, text)
		}
	}
}
