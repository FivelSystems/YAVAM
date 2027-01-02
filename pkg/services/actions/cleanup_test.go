package actions

import (
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"yavam/pkg/models"
)

func withDate(library Library, dates map[string]string) Library {
	for i := range library.Packages {
		relative, _ := filepath.Rel(library.Path, library.Packages[i].FilePath)
		library.Packages[i].CreationDate = dates[filepath.ToSlash(relative)]
	}
	return library
}

// suggested lists the suggested files of a kind, relative to the main library.
func suggested(findings []Finding, kind models.CleanupKind) []string {
	paths := []string{}
	for _, finding := range findings {
		if finding.Kind == kind && finding.IsSuggested {
			relative, _ := filepath.Rel(mainLibrary, finding.Path)
			paths = append(paths, filepath.ToSlash(relative))
		}
	}
	return paths
}

func countKind(findings []Finding, kind models.CleanupKind) int {
	return len(slices.DeleteFunc(slices.Clone(findings), func(f Finding) bool { return f.Kind != kind }))
}

func TestWhichCopyIsKept(t *testing.T) {
	hair := "hair"
	dates := map[string]string{
		"A.B.1.var": "2024-01-01T00:00:00Z", "looks/A.B.1.var": "2025-01-01T00:00:00Z", "hair/A.B.1.var": "2023-01-01T00:00:00+02:00",
		"off/A.B.1.var.disabled": "2026-01-01T00:00:00Z", "off2/A.B.1.var.disabled": "2020-01-01T00:00:00Z",
	}
	top, looks, inHair := file{name: "A.B.1"}, file{name: "looks/A.B.1"}, file{name: "hair/A.B.1"}
	cases := map[string]struct {
		files []file
		query CleanupQuery
		want  []string
	}{
		"the only one in a folder":        {[]file{top, looks}, CleanupQuery{}, []string{"A.B.1.var"}},
		"two in folders":                  {[]file{top, looks, inHair}, CleanupQuery{}, []string{}},
		"a chosen folder":                 {[]file{top, looks, inHair}, CleanupQuery{Folder: &hair}, []string{"A.B.1.var", "looks/A.B.1.var"}},
		"newest":                          {[]file{top, looks, inHair}, CleanupQuery{Keep: KeepNewest}, []string{"A.B.1.var", "hair/A.B.1.var"}},
		"oldest":                          {[]file{top, looks, inHair}, CleanupQuery{Keep: KeepOldest}, []string{"A.B.1.var", "looks/A.B.1.var"}},
		"newest is disabled":              {[]file{top, {name: "off/A.B.1", disabled: true}}, CleanupQuery{Keep: KeepNewest}, []string{"off/A.B.1.var.disabled"}},
		"oldest is disabled":              {[]file{top, {name: "off2/A.B.1", disabled: true}}, CleanupQuery{Keep: KeepOldest}, []string{"off2/A.B.1.var.disabled"}},
		"the one in a folder is disabled": {[]file{top, {name: "off/A.B.1", disabled: true}}, CleanupQuery{}, []string{}},
	}
	for name, c := range cases {
		c.query.Library = mainLibrary
		findings := NewCatalog([]Library{withDate(libraryOf(mainLibrary, c.files...), dates)}, nil).FindCleanup(c.query)
		if got := suggested(findings, models.CleanupDuplicate); !slices.Equal(got, c.want) || countKind(findings, models.CleanupDuplicate) != len(c.files) {
			t.Errorf("%s: got %v, want %v", name, got, c.want)
		}
	}
}

func TestWhatIsNoDuplicate(t *testing.T) {
	library := libraryOf(mainLibrary, file{name: "A.B.1"}, file{name: "x/A.B.1"}, file{name: "one/..1"}, file{name: "two/..1"}, file{name: "y/A.C.1"}, file{name: "A.C.1", corrupt: true})
	library.Packages[1].Size = 5
	findings := NewCatalog([]Library{library}, nil).FindCleanup(CleanupQuery{Library: mainLibrary})
	if len(findings) != 1 || findings[0].Kind != models.CleanupCorrupt {
		t.Errorf("findings %+v", findings)
	}

	renamed := libraryOf(mainLibrary, file{name: "A.B.1"}, file{name: "x/A.B.1"})
	renamed.Packages[1].FileName, renamed.Packages[1].FilePath = "A.B.1 copy.var", mainLibrary+`\x\A.B.1 copy.var`
	findings = NewCatalog([]Library{renamed}, nil).FindCleanup(CleanupQuery{Library: mainLibrary, Keep: KeepNewest})
	if len(findings) != 2 || len(suggested(findings, models.CleanupDuplicate)) != 0 {
		t.Errorf("copies under different names are for the user to decide: %+v", findings)
	}
}

func TestOldVersions(t *testing.T) {
	old, current := file{name: "A.B.2"}, file{name: "A.B.10"}
	cases := map[string]struct {
		libraries []Library
		want      FindingReason
		isListed  bool
	}{
		"versions are numbers":            {[]Library{libraryOf(mainLibrary, old, current)}, NewerExists, true},
		"the newer one is corrupt":        {[]Library{libraryOf(mainLibrary, old, file{name: "A.B.10", corrupt: true})}, "", false},
		"the newer one is disabled":       {[]Library{libraryOf(mainLibrary, old, file{name: "A.B.10", disabled: true})}, NewerIsDisabled, true},
		"a disabled package asks for it":  {[]Library{libraryOf(mainLibrary, old, current, file{name: "C.Scene.1", needs: []string{"a.b.2"}, disabled: true})}, AskedFor, true},
		"any version will do":             {[]Library{libraryOf(mainLibrary, old, current, file{name: "C.Scene.1", needs: []string{"A.B.latest"}})}, NewerExists, true},
		"another library asks for it":     {[]Library{libraryOf(mainLibrary, old, current), libraryOf(archive, file{name: "C.Scene.1", needs: []string{"A.B.2"}})}, AskedFor, true},
		"another library has its own":     {[]Library{libraryOf(mainLibrary, old, current), libraryOf(archive, old, file{name: "C.Scene.1", needs: []string{"A.B.2"}})}, NewerExists, true},
		"it is listed as duplicate first": {[]Library{libraryOf(mainLibrary, old, file{name: "x/A.B.2"}, current)}, "", false},
	}
	for name, c := range cases {
		findings := NewCatalog(c.libraries, nil).FindCleanup(CleanupQuery{Library: mainLibrary})
		at := slices.IndexFunc(findings, func(f Finding) bool { return f.Kind == models.CleanupObsolete })
		if (at >= 0) != c.isListed {
			t.Errorf("%s: %+v", name, findings)
			continue
		}
		if at >= 0 && (findings[at].Reason != c.want || findings[at].IsSuggested != (c.want == NewerExists) || (findings[at].User != nil) != (c.want == AskedFor)) {
			t.Errorf("%s: %+v", name, findings[at])
		}
	}
}

func TestObtainableCountsWhatDependsOnIt(t *testing.T) {
	catalog := NewCatalog([]Library{
		libraryOf(mainLibrary,
			file{name: "A.Free.1"}, file{name: "A.Off.1", disabled: true}, file{name: "A.Paid.1", license: "PC EA"}, file{name: "A.Unknown.1"},
			file{name: "A.Needed.1"}, file{name: "B.User.1", needs: []string{"A.Needed.latest"}, disabled: true},
			file{name: "A.Elsewhere.1"}, file{name: "A.Both.1"}, file{name: "A.Old.1"}, file{name: "A.Old.2"}),
		libraryOf(archive, file{name: "C.User.1", needs: []string{"A.Elsewhere.1", "A.Both.1"}}, file{name: "A.Both.2"}),
	}, nil)
	var found []string
	for _, pkg := range catalog.Obtainable(mainLibrary, func(id string) bool { return !strings.Contains(id, "Unknown") && !strings.Contains(id, "User") }) {
		found = append(found, fmt.Sprintf("%s.%s:%d", pkg.Name, pkg.Version, pkg.UserCount))
	}
	if want := []string{"Both.1:0", "Elsewhere.1:1", "Free.1:0", "Needed.1:1", "Off.1:0", "Old.2:0"}; !slices.Equal(found, want) {
		t.Errorf("got %v", found)
	}
}

func TestNeededPackagesGoOnlyWhenPickedAsSuch(t *testing.T) {
	files := []file{{name: "A.Look.1"}}
	for number := range maxUsersNamed + 10 {
		files = append(files, file{name: fmt.Sprintf("B.Scene%d.1", number), needs: []string{"A.Look.1"}})
	}
	libraries := []Library{libraryOf(mainLibrary, files...), libraryOf(archive, file{name: "C.Scene.1", needs: []string{"A.Look.1"}})}
	offered := NewOffer("A.Look.1.var", 1, "", true)
	offered.Size = 10
	look := in(mainLibrary, "A.Look.1.var")

	expect(t, build(t, NewCatalog(libraries, []Package{offered}), removalOf(models.CleanupOnline, look...)), "Main/Look.1:locked:used")
	expect(t, build(t, NewCatalog(libraries, nil), removalOf(models.CleanupOnlineNeeded, look...)), "Main/Look.1:locked:not-offered")
	plan := build(t, NewCatalog(libraries, []Package{offered}), removalOf(models.CleanupOnlineNeeded, look...))
	if c := plan.Rows[0].Copies[0]; c.State != Run || c.Cleanup != models.CleanupOnlineNeeded {
		t.Errorf("%+v", c)
	}
	if removal := plan.Removal; removal.BrokenCount != maxUsersNamed+11 || len(removal.Broken) != maxUsersNamed {
		t.Errorf("%d broken, %d named", removal.BrokenCount, len(removal.Broken))
	}

	request := removalOf(models.CleanupOnlineNeeded, look...)
	request.Overrides = map[string]bool{look[0]: false}
	expect(t, build(t, NewCatalog(libraries, []Package{offered}), request), "Main/Look.1:skip:skipped")
}

func removalOf(kind models.CleanupKind, paths ...string) Request {
	request := Request{Mode: Delete, Paths: paths, Targets: []string{mainLibrary}, Cleanup: make(map[string]models.CleanupKind)}
	for _, path := range paths {
		request.Cleanup[path] = kind
	}
	return request
}

func TestOnlyTheSameFreeFileMayGoToBeDownloadedAgain(t *testing.T) {
	offer := func(size int64, license string, canDownload bool) Package {
		offered := NewOffer("A.Look.1.var", 1, "", canDownload)
		offered.Size, offered.LicenseType = size, license
		return offered
	}
	user := file{name: "B.Scene.1", needs: []string{"A.Look.1"}}
	cases := map[string]struct {
		offers []Package
		others []Library
		want   string
	}{
		"free":                 {[]Package{offer(10, "CC BY", true)}, nil, "run"},
		"not found any more":   {nil, nil, "locked:not-offered"},
		"another size":         {[]Package{offer(11, "CC BY", true)}, nil, "locked:not-offered"},
		"paid":                 {[]Package{offer(10, "PC", true)}, nil, "locked:not-offered"},
		"only on another site": {[]Package{offer(10, "CC BY", false)}, nil, "locked:not-offered"},
		"needed meanwhile":     {[]Package{offer(10, "CC BY", true)}, []Library{libraryOf(archive, user)}, "locked:used"},
	}
	for name, c := range cases {
		catalog := NewCatalog(append([]Library{libraryOf(mainLibrary, file{name: "A.Look.1"})}, c.others...), c.offers)
		request := removalOf(models.CleanupOnline, in(mainLibrary, "A.Look.1.var")...)
		request.Overrides = map[string]bool{request.Paths[0]: true}
		if got := outcome(build(t, catalog, request)); !slices.Equal(got, []string{"Main/Look.1:" + c.want}) {
			t.Errorf("%s: %v", name, got)
		}
	}
}

func TestKeepersAreNeverOnTheirWayOut(t *testing.T) {
	catalog := NewCatalog([]Library{libraryOf(mainLibrary,
		file{name: "A.B.1"}, file{name: "A.B.2"}, file{name: "A.B.3"},
		file{name: "C.D.1"}, file{name: "x/C.D.1", disabled: true}, file{name: "y/C.D.1"},
	)}, nil)
	keepers := func(request Request) map[string]string {
		found := make(map[string]string)
		for _, row := range build(t, catalog, request).Rows {
			for _, c := range row.Copies {
				if c.State == Run {
					found[filepath.Base(filepath.Dir(c.Path))+"/"+filepath.Base(c.Path)] = strings.TrimPrefix(c.Keeper, mainLibrary+`\`)
				}
			}
		}
		return found
	}
	old := keepers(removalOf(models.CleanupObsolete, in(mainLibrary, "A.B.1.var", "A.B.2.var")...))
	if old["Main/A.B.1.var"] != "A.B.3.var" || old["Main/A.B.2.var"] != "A.B.3.var" {
		t.Errorf("old versions: %v", old)
	}
	if one := keepers(removalOf(models.CleanupDuplicate, in(mainLibrary, "C.D.1.var")...)); one["Main/C.D.1.var"] != `y\C.D.1.var` {
		t.Errorf("an enabled copy is preferred: %v", one)
	}
	all := keepers(removalOf(models.CleanupDuplicate, in(mainLibrary, "C.D.1.var", "x/C.D.1.var.disabled", "y/C.D.1.var")...))
	if len(all) != 3 || all["Main/C.D.1.var"] != "" {
		t.Errorf("every copy: %v", all)
	}
}

func TestWhatComesAlongMustBeObtainableToo(t *testing.T) {
	offer := func(id string) Package {
		offered := NewOffer(id+".var", 1, "", true)
		offered.Size = 10
		return offered
	}
	libraries := []Library{libraryOf(mainLibrary,
		file{name: "A.Look.1", needs: []string{"A.Skin.1", "A.Hat.1"}}, file{name: "A.Skin.1"}, file{name: "A.Hat.1"})}
	request := removalOf(models.CleanupOnline, in(mainLibrary, "A.Look.1.var")...)
	request.IncludeDependencies, request.IncludeUsed = true, true
	plan := build(t, NewCatalog(libraries, []Package{offer("A.Look.1"), offer("A.Skin.1")}), request)
	expect(t, plan, "Main/Look.1:run", "Main/Skin.1:run", "Main/Hat.1:locked:not-offered")
	for _, row := range plan.Rows {
		if row.Copies[0].Cleanup != models.CleanupOnline {
			t.Errorf("%s would go without being checked", row.Package.Name)
		}
	}
}
