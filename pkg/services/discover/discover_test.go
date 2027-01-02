package discover

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"yavam/pkg/hub"
	"yavam/pkg/hub/hubtest"
	"yavam/pkg/models"
	"yavam/pkg/services/actions"
)

const (
	open  = `C:\Open`
	other = `C:\Other`
)

func library(path string, ids map[string][]string) actions.Library {
	library := actions.Library{Library: models.Library{Path: path, CanEdit: true, CanDownload: true}}
	for id, needs := range ids {
		parts := strings.Split(id, ".")
		dependencies := make(map[string]interface{})
		for _, need := range needs {
			dependencies[need] = nil
		}
		library.Packages = append(library.Packages, models.VarPackage{
			FilePath: path + `\` + id + ".var", FileName: id + ".var", IsEnabled: true, Type: "Look",
			Meta: models.MetaJSON{Creator: parts[0], PackageName: parts[1], Version: parts[2], Dependencies: dependencies},
		})
	}
	return library
}

// example is a library that lacks a hat and a wig, and has an old skin. Another
// library has the shoes it needs.
func example() (*hubtest.Hub, *actions.Catalog) {
	source := &hubtest.Hub{Resources: []hub.Resource{
		{ID: 1, Title: "A nice look", Type: "Looks", Category: "Free", Downloadable: true, Files: []hub.File{hubtest.File("B.Look.1", 10)},
			Dependencies: hub.DependencyGroups{"B.Look": {{ID: "A.Skin.latest"}, {ID: "C.Hat.1"}, {ID: "D.Gone.1"}}}},
		{ID: 2, Title: "Skins", Type: "Skins", Category: "Free", Downloadable: true, Files: []hub.File{hubtest.File("A.Skin.3", 20), hubtest.File("A.Skin2.1", 5)}},
		{ID: 3, Title: "Hat", Category: "Paid", Downloadable: true, Files: []hub.File{hubtest.File("C.Hat.2", 30)}},
		{ID: 4, Title: "Elsewhere", Creator: "E", Category: "Free", Version: "v1"},
	}}
	catalog := actions.NewCatalog([]actions.Library{
		library(open, map[string][]string{"A.Scene.1": {"C.Hat.latest", "D.Wig.1", "F.Shoes.1", "System.Thing.1"}, "A.Scene2.1": {"C.Hat.latest"}, "A.Skin.1": nil}),
		library(other, map[string][]string{"F.Shoes.1": nil}),
	}, nil)
	return source, catalog
}

func titles(page Page) []string {
	var shown []string
	for _, listing := range page.Listings {
		shown = append(shown, listing.ID)
	}
	return shown
}

func TestBrowseShowsEveryFileNextToWhatIsHere(t *testing.T) {
	source, catalog := example()
	page, err := NewService(source).Browse(context.Background(), catalog, Query{Library: open, Text: "x", PerPage: 1000})
	if err != nil {
		t.Fatal(err)
	}
	if got := titles(page); !slices.Equal(got, []string{"B.Look.1", "A.Skin.3", "A.Skin2.1", "C.Hat.2", "page-4"}) || page.PerPage != maxPerPage {
		t.Fatalf("listings %v, %d per page", got, page.PerPage)
	}
	look, skin, second, hat, elsewhere := page.Listings[0], page.Listings[1], page.Listings[2], page.Listings[3], page.Listings[4]
	if look.Title != "A nice look" || second.Title != "Skin2" || look.Type != "Look" || !look.CanDownload {
		t.Errorf("look %+v, second skin %+v", look, second)
	}
	if !skin.HasUpdate || skin.InstalledVersion != "1" || !slices.Equal(skin.InstalledIn, []string{open}) {
		t.Errorf("skin %+v", skin.Standing)
	}
	if hat.Price != hub.Paid || hat.NeededBy != 2 || hat.HasUpdate {
		t.Errorf("hat %+v", hat)
	}
	if elsewhere.CanDownload || elsewhere.FileName != "" || elsewhere.Creator != "E" {
		t.Errorf("elsewhere %+v", elsewhere)
	}
}

func TestListsAreMadeWithoutNamingTheLibrary(t *testing.T) {
	source, catalog := example()
	service := NewService(source)
	counts, err := service.Counts(context.Background(), catalog, open)
	if err != nil || counts != (Counts{Missing: 1, Updates: 1}) {
		t.Fatalf("counts %+v, %v", counts, err)
	}
	slices.Sort(source.Asked)
	if !slices.Equal(source.Asked, []string{"A.Skin.3", "C.Hat.2"}) {
		t.Errorf("counting sent %v to the Hub", source.Asked)
	}
	for list, want := range map[List]string{Missing: "C.Hat.2", Updates: "A.Skin.3"} {
		page, err := service.Browse(context.Background(), catalog, Query{Library: open, Lists: []List{list}, PerPage: 10})
		if got := titles(page); err != nil || !slices.Equal(got, []string{want}) || page.Total != 1 {
			t.Errorf("%s: %v, %v", list, got, err)
		}
	}
	if slices.Contains(source.Asked, "D.Wig.1") {
		t.Error("a package the Hub does not have was sent to it")
	}
	page, err := service.Browse(context.Background(), catalog, Query{Library: open, Lists: []List{Missing}, Text: "wig", PerPage: 10})
	if err != nil || page.Total != 0 {
		t.Errorf("filtered: %+v, %v", page, err)
	}
}

func TestPackagesThatWereTakenDownAreNotOffered(t *testing.T) {
	source, catalog := example()
	source.TakenDown = []string{"A.Skin.4", "C.Hat.3", "D.Wig.1"}
	service := NewService(source)
	counts, err := service.Counts(context.Background(), catalog, open)
	if err != nil || counts != (Counts{Missing: 1, Updates: 1}) {
		t.Errorf("counts %+v, %v", counts, err)
	}
	for list, want := range map[List]string{Missing: "C.Hat.2", Updates: "A.Skin.3"} {
		page, err := service.Browse(context.Background(), catalog, Query{Library: open, Lists: []List{list}, PerPage: 10})
		if got := titles(page); err != nil || !slices.Equal(got, []string{want}) || page.Total != 1 || !page.Listings[0].CanDownload {
			t.Errorf("%s: %v, %v", list, got, err)
		}
	}
	needs, err := service.FindMissing(context.Background(), catalog, open+`\A.Scene.1.var`, true)
	if err != nil {
		t.Fatal(err)
	}
	for _, need := range needs {
		if want := map[string]string{"c.hat": "C.Hat.2"}[strings.ToLower(need.Creator+"."+need.Name)]; need.ID != want {
			t.Errorf("%s: %+v", need.Declared, need)
		}
	}

	source.Resources[1].Files = nil
	if counts, err := service.Counts(context.Background(), catalog, open); err != nil || counts.Updates != 0 {
		t.Errorf("only versions that are gone: %+v, %v", counts, err)
	}
}

func TestDetailSaysWhereDependenciesAre(t *testing.T) {
	source, catalog := example()
	service := NewService(source)
	detail, err := service.Detail(context.Background(), catalog, open, "b.look.1")
	if err != nil || len(detail.Dependencies) != 3 {
		t.Fatalf("%+v, %v", detail, err)
	}
	skin, hat, gone := detail.Dependencies[0], detail.Dependencies[1], detail.Dependencies[2]
	if skin.Library != open || skin.IsOtherVersion {
		t.Errorf("skin %+v", skin)
	}
	if hat.ID != "C.Hat.2" || !hat.CanDownload || !hat.IsOtherVersion || hat.Size != 30 {
		t.Errorf("hat %+v", hat)
	}
	if gone.ID != "" || gone.Path != "" {
		t.Errorf("gone %+v", gone)
	}

	hatPage, err := service.Detail(context.Background(), catalog, open, "C.Hat.2")
	if err != nil || len(hatPage.MissingFor) != 2 {
		t.Errorf("hat: %+v, %v", hatPage.MissingFor, err)
	}
	for _, id := range []string{"Nobody.Nothing.1", "page-99", "page-x"} {
		if _, err := service.Detail(context.Background(), catalog, open, id); !errors.Is(err, ErrUnknownPackage) {
			t.Errorf("%s: %v", id, err)
		}
	}
}

func TestFindMissingStaysHereUntilAsked(t *testing.T) {
	source, catalog := example()
	service := NewService(source)
	scene := open + `\A.Scene.1.var`

	needs, err := service.FindMissing(context.Background(), catalog, scene, false)
	if err != nil || len(needs) != 3 || len(source.Asked) != 0 {
		t.Fatalf("needs %+v, asked %v, %v", needs, source.Asked, err)
	}
	if shoes := needs[2]; shoes.Library != other {
		t.Errorf("shoes %+v", shoes)
	}
	needs, err = service.FindMissing(context.Background(), catalog, scene, true)
	if err != nil || needs[0].ID != "C.Hat.2" || needs[1].ID != "" {
		t.Errorf("online: %+v, %v", needs, err)
	}
	if !slices.Equal(source.Asked, []string{"C.Hat.2"}) {
		t.Errorf("the Hub was asked for %v", source.Asked)
	}
}

func TestOffersBringTheirDependencies(t *testing.T) {
	source, catalog := example()
	service := NewService(source)
	offers, err := service.Offers(context.Background(), catalog, []string{"B.Look.1"}, true)
	if err != nil {
		t.Fatal(err)
	}
	catalog.AddOffers(offers)
	plan, err := catalog.Build(actions.Request{Mode: actions.Install, Offers: []string{"B.Look.1"}, Targets: []string{open}, IncludeDependencies: true})
	if err != nil {
		t.Fatal(err)
	}
	var running []string
	for _, row := range plan.Rows {
		if row.Copies[0].State == actions.Run {
			running = append(running, row.Package.FileName)
		}
	}
	if !slices.Equal(running, []string{"B.Look.1.var", "C.Hat.2.var"}) || plan.Rows[0].Missing != 1 {
		t.Errorf("running %v, missing %d", running, plan.Rows[0].Missing)
	}
	source.IsDown = true
	if _, err := service.Offers(context.Background(), catalog, []string{"B.Look.1"}, true); !errors.Is(err, hub.ErrUnreachable) {
		t.Errorf("err = %v", err)
	}
}
