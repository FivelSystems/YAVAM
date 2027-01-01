package actions

import (
	"path/filepath"
	"slices"
	"testing"
)

func offered(ids ...string) []Package {
	var offers []Package
	for _, id := range ids {
		offers = append(offers, NewOffer(id+".var", 1, "", true))
	}
	return offers
}

func TestAnOfferThatIsHereIsCopied(t *testing.T) {
	sources := []Library{libraryOf(mainLibrary), libraryOf(archive, file{name: "A.Look.3", disabled: true})}
	request := Request{Mode: Install, Offers: []string{"A.Look.3"}, Targets: []string{mainLibrary, archive}}
	plan := build(t, NewCatalog(sources, offered("A.Look.3", "A.Look.4")), request)
	expect(t, plan, "Archive/Look.3:locked:already-there", "Main/Look.3:run")
	if plan.Rows[0].Package.Online != nil {
		t.Error("it would be downloaded although another library has it")
	}

	sources[1].CanDownload = false
	plan = build(t, NewCatalog(sources, offered("A.Look.3", "A.Look.4")), request)
	if plan.Rows[0].Package.Online == nil {
		t.Error("it would be copied out of a library that does not allow that")
	}
}

func TestInstallReplacesAnUnreadableCopy(t *testing.T) {
	broken := filepath.Join(mainLibrary, "sub", "A.Look.3.var")
	target := Request{Mode: Install, Targets: []string{mainLibrary}}

	online := target
	online.Offers = []string{"A.Look.3"}
	local := target
	local.Paths = in(archive, "A.Look.3.var")
	for name, test := range map[string]struct {
		request Request
		archive Library
	}{
		"from the Hub":           {online, libraryOf(archive)},
		"from the other library": {local, libraryOf(archive, file{name: "A.Look.3"})},
	} {
		catalog := NewCatalog([]Library{libraryOf(mainLibrary, file{name: "sub/A.Look.3", corrupt: true}), test.archive}, offered("A.Look.3"))
		plan := build(t, catalog, test.request)
		if got := plan.Rows[0].Copies[0]; got.State != Run || got.Replaces != broken || got.ReplacesSize != 10 {
			t.Errorf("%s: %+v", name, got)
		}
	}
}

func TestDependenciesPreferTheVersionAskedFor(t *testing.T) {
	look := offered("A.Look.1")[0].WithDependencies([]string{"A.Skin.2", "A.Hair.latest", "A.Hat.min3"})
	offers := append(offered("A.Skin.2", "A.Skin.9", "A.Hair.4", "A.Hat.2"), look)
	catalog := NewCatalog([]Library{libraryOf(mainLibrary, file{name: "A.Skin.1"}, file{name: "A.Hair.1"})}, offers)
	plan := build(t, catalog, Request{Mode: Install, Offers: []string{"A.Look.1"}, Targets: []string{mainLibrary}, IncludeDependencies: true})
	expect(t, plan, "Main/Look.1:run", "Main/Skin.2:run", "Main/Hair.1:locked:already-there", "Main/Hat.2:run")
}

func TestStandingPrefersTheOpenLibrary(t *testing.T) {
	catalog := NewCatalog([]Library{
		libraryOf(archive, file{name: "A.Skin.2"}),
		libraryOf(mainLibrary, file{name: "A.Skin.2"}, file{name: "A.Hat.5", corrupt: true}, file{name: "A.Scene.1", needs: []string{"A.Hat.latest", "A.Wig.1"}}, file{name: "A.Off.1", needs: []string{"A.Wig.1"}, disabled: true}),
	}, nil)
	skin := catalog.StandingOf("A.Skin.3", mainLibrary)
	if !skin.HasUpdate || !slices.Equal(skin.InstalledIn, []string{mainLibrary, archive}) || skin.InstalledPath != filepath.Join(mainLibrary, "A.Skin.2.var") {
		t.Errorf("skin %+v", skin)
	}
	if older := catalog.StandingOf("A.Skin.1", mainLibrary); older.HasUpdate || older.InstalledVersion != "2" {
		t.Errorf("an older version %+v", older)
	}
	if wig := catalog.StandingOf("A.Wig.1", mainLibrary); wig.NeededBy != 1 {
		t.Errorf("wig %+v", wig)
	}
	needs := catalog.MissingFrom(mainLibrary)
	if len(needs) != 1 || !slices.Equal(needs[0].Declared, []string{"A.Wig.1"}) {
		t.Errorf("needs %+v", needs)
	}
}
