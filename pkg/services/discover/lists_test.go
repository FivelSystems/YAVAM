package discover

import (
	"context"
	"slices"
	"testing"

	"yavam/pkg/hub"
	"yavam/pkg/services/actions"
)

func TestListsTakeTheSameFiltersAsTheHub(t *testing.T) {
	source, catalog := example()
	source.Resources[1].Tags = "smooth, soft"
	source.Resources[2].Type, source.Resources[2].Files[0].License = "Clothing", "PC"
	service := NewService(source)
	both := []List{Missing, Updates}
	for name, c := range map[string]struct {
		query Query
		want  []string
	}{
		"both lists":            {Query{Lists: both}, []string{"C.Hat.2", "A.Skin.3"}},
		"by name":               {Query{Lists: both, Sort: "name"}, []string{"A.Skin.3", "C.Hat.2"}},
		"a category of the Hub": {Query{Lists: both, Types: []string{"clothing"}}, []string{"C.Hat.2"}},
		"a category from here":  {Query{Lists: both, Types: []string{"Look"}}, []string{"A.Skin.3"}},
		"a tag":                 {Query{Lists: both, Tag: "Soft"}, []string{"A.Skin.3"}},
		"paid":                  {Query{Lists: both, Price: hub.Paid}, []string{"C.Hat.2"}},
		"free":                  {Query{Lists: both, Price: hub.Free}, []string{"A.Skin.3"}},
		"a creator":             {Query{Lists: both, Creator: "c"}, []string{"C.Hat.2"}},
		"nothing fits":          {Query{Lists: []List{Updates}, Types: []string{"Clothing"}}, nil},
		"not that category":     {Query{Lists: both, Excluded: Excluded{Types: []string{"Look"}}}, []string{"C.Hat.2"}},
		"not that tag":          {Query{Lists: both, Excluded: Excluded{Tags: []string{"soft"}}}, []string{"C.Hat.2"}},
		"not that creator":      {Query{Lists: both, Excluded: Excluded{Creators: []string{"a"}}}, []string{"C.Hat.2"}},
		"not that price":        {Query{Lists: both, Excluded: Excluded{Prices: []hub.Price{hub.Free}}}, []string{"C.Hat.2"}},
		"not that word":         {Query{Lists: both, Excluded: Excluded{Words: []string{"hat"}}}, []string{"A.Skin.3"}},
	} {
		c.query.Library, c.query.PerPage = open, 10
		page, err := service.Browse(context.Background(), catalog, c.query)
		if got := titles(page); err != nil || !slices.Equal(got, c.want) || page.Total != len(c.want) {
			t.Errorf("%s: %v of %d, %v", name, got, page.Total, err)
		}
	}
}

func TestListsAskForCategoriesNobodyKnowsHere(t *testing.T) {
	source, _ := example()
	old := library(open, map[string][]string{"A.Skin.1": nil})
	old.Packages[0].Type = "Unknown"
	page, err := NewService(source).Browse(context.Background(), actions.NewCatalog([]actions.Library{old}, nil), Query{Library: open, Lists: []List{Updates}, Types: []string{"Skin"}, PerPage: 10})
	if got := titles(page); err != nil || !slices.Equal(got, []string{"A.Skin.3"}) || page.Listings[0].Type != "Skin" {
		t.Errorf("%v, %v", got, err)
	}
}

func TestSearchLeavesOut(t *testing.T) {
	source, catalog := example()
	service := NewService(source)
	everything := []string{"B.Look.1", "A.Skin.3", "A.Skin2.1", "C.Hat.2", "page-4"}
	for name, c := range map[string]struct {
		excluded Excluded
		missing  []string
	}{
		"a category": {Excluded{Types: []string{"skin"}}, []string{"A.Skin.3", "A.Skin2.1"}},
		"a price":    {Excluded{Prices: []hub.Price{hub.Paid}}, []string{"C.Hat.2"}},
		"a word":     {Excluded{Words: []string{"nice"}}, []string{"B.Look.1"}},
		"updates":    {Excluded{Lists: []List{Updates}}, []string{"A.Skin.3"}},
		"missing":    {Excluded{Lists: []List{Missing}}, []string{"C.Hat.2"}},
	} {
		page, err := service.Browse(context.Background(), catalog, Query{Library: open, Excluded: c.excluded, PerPage: 50})
		want := slices.DeleteFunc(slices.Clone(everything), func(id string) bool { return slices.Contains(c.missing, id) })
		if got := titles(page); err != nil || !slices.Equal(got, want) {
			t.Errorf("without %s: %v, %v", name, got, err)
		}
	}
}
