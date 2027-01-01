package actions

import (
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"yavam/pkg/models"
)

const (
	mainLibrary = `C:\Main`
	archive     = `C:\Archive`
)

// file describes a package: "sub/A.Look.1", optionally disabled or corrupt.
type file struct {
	name     string
	needs    []string
	license  string
	disabled bool
	corrupt  bool
}

func libraryOf(path string, files ...file) Library {
	library := Library{Library: models.Library{Path: path, CanEdit: true, CanDownload: true, CanDownloadMany: true, LastScannedAt: 1}}
	for _, f := range files {
		base := filepath.Base(filepath.FromSlash(f.name))
		parts := strings.Split(base, ".")
		suffix := ".var"
		if f.disabled {
			suffix += ".disabled"
		}
		needs := make(map[string]interface{}, len(f.needs))
		for _, id := range f.needs {
			needs[id] = nil
		}
		library.Packages = append(library.Packages, models.VarPackage{
			FilePath: filepath.Join(path, filepath.FromSlash(f.name)) + suffix, FileName: base + suffix, Size: 10,
			IsEnabled: !f.disabled, IsCorrupt: f.corrupt, LicenseType: f.license,
			Meta: models.MetaJSON{Creator: parts[0], PackageName: parts[1], Version: parts[2], Dependencies: needs},
		})
	}
	return library
}

func build(t *testing.T, catalog *Catalog, request Request) *Plan {
	t.Helper()
	plan, err := catalog.Build(request)
	if err != nil {
		t.Fatal(err)
	}
	return plan
}

// outcome lists the copies as "library/Name.Version:state[:reason]".
func outcome(plan *Plan) []string {
	var lines []string
	for _, row := range plan.Rows {
		for _, c := range row.Copies {
			line := fmt.Sprintf("%s/%s.%s:%s", filepath.Base(c.Library), row.Package.Name, row.Package.Version, c.State)
			if c.Reason != "" {
				line += ":" + string(c.Reason)
			}
			lines = append(lines, line)
		}
	}
	slices.Sort(lines)
	return lines
}

func expect(t *testing.T, plan *Plan, want ...string) {
	t.Helper()
	slices.Sort(want)
	if got := outcome(plan); !slices.Equal(got, want) {
		t.Errorf("got  %v\nwant %v", got, want)
	}
}

func in(library string, names ...string) []string {
	paths := make([]string, len(names))
	for i, name := range names {
		paths[i] = filepath.Join(library, filepath.FromSlash(name))
	}
	return paths
}

func TestDeleteKeepsDependenciesThatOthersUse(t *testing.T) {
	catalog := NewCatalog([]Library{libraryOf(mainLibrary,
		file{name: "A.Look.1", needs: []string{"A.Skin.latest", "A.Hair.1"}},
		file{name: "B.Scene.1", needs: []string{"A.Hair.latest"}},
		file{name: "A.Skin.1"}, file{name: "A.Hair.1", needs: []string{"A.Base.1"}}, file{name: "A.Base.1"},
	)}, nil)
	request := Request{Mode: Delete, Paths: in(mainLibrary, "A.Look.1.var"), Targets: []string{mainLibrary}, IncludeDependencies: true}

	plan := build(t, catalog, request)
	expect(t, plan, "Main/Look.1:run", "Main/Skin.1:run", "Main/Hair.1:skip:used", "Main/Base.1:skip:used")
	if plan.Removal.KeptForOthers != 2 || len(plan.Removal.LastCopies) != 2 || plan.Removal.BrokenCount != 0 {
		t.Errorf("removal: %+v", plan.Removal)
	}

	request.IncludeUsed = true
	plan = build(t, catalog, request)
	expect(t, plan, "Main/Look.1:run", "Main/Skin.1:run", "Main/Hair.1:run:used", "Main/Base.1:run")
	if plan.Removal.BrokenCount != 1 || plan.Removal.Broken[0].Name != "Scene" {
		t.Errorf("broken: %+v", plan.Removal)
	}
}

func TestPickedPackageThatOthersUseStaysUnlessAsked(t *testing.T) {
	catalog := NewCatalog([]Library{libraryOf(mainLibrary, file{name: "A.Skin.1"}, file{name: "B.Look.1", needs: []string{"A.Skin.1"}})}, nil)
	request := Request{Mode: Delete, Paths: in(mainLibrary, "A.Skin.1.var"), Targets: []string{mainLibrary}}
	expect(t, build(t, catalog, request), "Main/Skin.1:skip:used")

	request.Overrides = map[string]bool{in(mainLibrary, "A.Skin.1.var")[0]: true}
	expect(t, build(t, catalog, request), "Main/Skin.1:run:used")
}

func TestNewerVersionStandsInUnlessTheExactOneIsNamed(t *testing.T) {
	skins := []file{{name: "A.Skin.1"}, {name: "A.Skin.2"}}
	request := Request{Mode: Delete, Paths: in(mainLibrary, "A.Skin.1.var"), Targets: []string{mainLibrary}}

	loose := NewCatalog([]Library{libraryOf(mainLibrary, append(skins, file{name: "B.Look.1", needs: []string{"A.Skin.latest"}})...)}, nil)
	expect(t, build(t, loose, request), "Main/Skin.1:run")
	exact := NewCatalog([]Library{libraryOf(mainLibrary, append(skins, file{name: "B.Look.1", needs: []string{"A.Skin.1"}})...)}, nil)
	expect(t, build(t, exact, request), "Main/Skin.1:skip:used")
}

func TestCopiesNobodyPickedAreOnlyOffered(t *testing.T) {
	catalog := NewCatalog([]Library{
		libraryOf(mainLibrary, file{name: "A.Look.1"}, file{name: "old/A.Look.1"}),
		libraryOf(archive, file{name: "A.Look.1"}, file{name: "B.Hat.1"}),
	}, nil)
	request := Request{Mode: Delete, Paths: append(in(mainLibrary, "A.Look.1.var"), in(archive, "B.Hat.1.var")...), Targets: []string{mainLibrary, archive}}
	plan := build(t, catalog, request)
	expect(t, plan, "Main/Look.1:run", "Archive/Look.1:available", "Archive/Hat.1:run")
	if !slices.Equal(plan.Removal.Untouched, []string{archive}) || len(plan.Removal.KeptTwins) != 1 || len(plan.Removal.LastCopies) != 1 {
		t.Errorf("removal: %+v", plan.Removal)
	}

	request.Chosen = []string{archive}
	expect(t, build(t, catalog, request), "Main/Look.1:run", "Archive/Look.1:run", "Archive/Hat.1:run")
}

func TestEnableAndDisableSkipWhatIsAlreadySo(t *testing.T) {
	catalog := NewCatalog([]Library{libraryOf(mainLibrary, file{name: "A.On.1"}, file{name: "A.Off.1", disabled: true}, file{name: "A.Bad.1", disabled: true, corrupt: true})}, nil)
	paths := in(mainLibrary, "A.On.1.var", "A.Off.1.var.disabled", "A.Bad.1.var.disabled")
	expect(t, build(t, catalog, Request{Mode: Enable, Paths: paths, Targets: []string{mainLibrary}}),
		"Main/On.1:locked:already-enabled", "Main/Off.1:run", "Main/Bad.1:locked:corrupt")
	expect(t, build(t, catalog, Request{Mode: Disable, Paths: paths, Targets: []string{mainLibrary}}),
		"Main/On.1:run", "Main/Off.1:locked:already-disabled", "Main/Bad.1:locked:already-disabled")
}

func TestInstallBringsDependenciesThatAreMissingThere(t *testing.T) {
	catalog := NewCatalog([]Library{
		libraryOf(mainLibrary, file{name: "A.Look.1", needs: []string{"A.Skin.1", "A.Hair.latest", "Z.Nowhere.1"}}, file{name: "A.Skin.1"}, file{name: "A.Hair.2"}),
		libraryOf(archive, file{name: "A.Hair.1"}),
	}, nil)
	plan := build(t, catalog, Request{Mode: Install, Paths: in(mainLibrary, "A.Look.1.var"), Targets: []string{archive}, IncludeDependencies: true})
	expect(t, plan, "Archive/Look.1:run", "Archive/Skin.1:run", "Archive/Hair.2:locked:already-there")
	if plan.Rows[0].Missing != 1 {
		t.Errorf("missing = %d, want 1", plan.Rows[0].Missing)
	}
}

func TestInstallFromOnlinePrefersWhatIsAlreadyHere(t *testing.T) {
	offers := []Package{
		Package{FileName: "A.Look.3.var", Creator: "A", Name: "Look", Version: "3", Online: &Offer{ID: "A.Look.3", CanDownload: true}}.WithDependencies([]string{"A.Skin.latest", "B.Hat.1", "C.Shop.1"}),
		{FileName: "A.Skin.9.var", Creator: "A", Name: "Skin", Version: "9", Online: &Offer{ID: "A.Skin.9", CanDownload: true}},
		{FileName: "B.Hat.1.var", Creator: "B", Name: "Hat", Version: "1", Online: &Offer{ID: "B.Hat.1", CanDownload: true}},
		{FileName: "C.Shop.1.var", Creator: "C", Name: "Shop", Version: "1", Online: &Offer{ID: "C.Shop.1"}},
	}
	catalog := NewCatalog([]Library{libraryOf(mainLibrary), libraryOf(archive, file{name: "A.Skin.2"})}, offers)
	plan := build(t, catalog, Request{Mode: Install, Offers: []string{"a.look.3"}, Targets: []string{mainLibrary}, IncludeDependencies: true})
	expect(t, plan, "Main/Look.3:run", "Main/Skin.2:run", "Main/Hat.1:run", "Main/Shop.1:locked:from-creator")
}

func TestDownloadLimits(t *testing.T) {
	library := libraryOf(mainLibrary, file{name: "A.One.1", needs: []string{"A.Base.1"}}, file{name: "A.Two.1"}, file{name: "A.Base.1"})
	library.HasBundleLimit, library.BundleLimit, library.BundleCountsDependencies = true, 2, true
	request := Request{Mode: Download, Paths: in(mainLibrary, "A.One.1.var", "A.Two.1.var"), IncludeDependencies: true}

	plan := build(t, NewCatalog([]Library{library}, nil), request)
	if len(plan.Limits) != 1 || plan.Limits[0].Used != 3 || plan.Limits[0].Limit != 2 || len(plan.Fitting) != 2 {
		t.Errorf("limits %+v, fitting %v", plan.Limits, plan.Fitting)
	}

	library.BundleCountsDependencies = false
	if plan := build(t, NewCatalog([]Library{library}, nil), request); plan.Limits[0].Used != 2 {
		t.Errorf("dependencies were counted: %+v", plan.Limits)
	}
	library.CanDownloadMany = false
	if plan := build(t, NewCatalog([]Library{library}, nil), request); plan.Limits[0].Limit != 1 || plan.Limits[0].Used != 3 {
		t.Errorf("one at a time: %+v", plan.Limits)
	}
	library.CanDownload = false
	expect(t, build(t, NewCatalog([]Library{library}, nil), request),
		"Main/One.1:locked:not-permitted", "Main/Two.1:locked:not-permitted", "Main/Base.1:locked:not-permitted")
}

func TestLibrariesWithoutPermissionAreLocked(t *testing.T) {
	library := libraryOf(mainLibrary, file{name: "A.One.1"})
	library.CanEdit = false
	expect(t, build(t, NewCatalog([]Library{library}, nil), Request{Mode: Delete, Paths: in(mainLibrary, "A.One.1.var"), Targets: []string{mainLibrary}}),
		"Main/One.1:locked:not-permitted")
}

func TestFilesOfANestedLibraryAreActedUponOnce(t *testing.T) {
	inner := filepath.Join(mainLibrary, "inner")
	owner := func(path string) string {
		if strings.HasPrefix(path, inner) {
			return inner
		}
		return mainLibrary
	}
	outer, nested := libraryOf(mainLibrary, file{name: "inner/A.One.1"}), libraryOf(inner, file{name: "A.One.1"})
	outer.OwnerOf, nested.OwnerOf = owner, owner
	plan := build(t, NewCatalog([]Library{outer, nested}, nil), Request{Mode: Delete, Paths: in(inner, "A.One.1.var"), Targets: []string{inner}})
	expect(t, plan, "inner/One.1:run")
}

func TestUnscannedLibrariesAreNamedBeforeDeleting(t *testing.T) {
	library := libraryOf(mainLibrary, file{name: "A.One.1"})
	library.LastScannedAt = 0
	plan := build(t, NewCatalog([]Library{library}, nil), Request{Mode: Delete, Paths: in(mainLibrary, "A.One.1.var"), Targets: []string{mainLibrary}})
	if !slices.Equal(plan.Unscanned, []string{mainLibrary}) {
		t.Errorf("unscanned = %v", plan.Unscanned)
	}
}

func TestWholeLibraryIsPlannedQuickly(t *testing.T) {
	const packages, limit = 12_000, 3 * time.Second
	files := make([]file, packages)
	var names []string
	for i := range files {
		files[i] = file{name: fmt.Sprintf("A.P%d.1", i), needs: []string{fmt.Sprintf("A.P%d.latest", (i+1)%packages), "A.P0.latest"}}
		names = append(names, fmt.Sprintf("A.P%d.1.var", i))
	}
	catalog := NewCatalog([]Library{libraryOf(mainLibrary, files...)}, nil)
	started := time.Now()
	build(t, catalog, Request{Mode: Delete, Paths: in(mainLibrary, names...), Targets: []string{mainLibrary}, IncludeDependencies: true})
	if spent := time.Since(started); spent > limit {
		t.Errorf("took %v", spent)
	}
}
