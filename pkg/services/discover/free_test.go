package discover

import (
	"context"
	"errors"
	"slices"
	"testing"

	"yavam/pkg/hub"
	"yavam/pkg/hub/hubtest"
	"yavam/pkg/services/actions"
)

func TestFindFreeAgain(t *testing.T) {
	paid := hubtest.File("A.Paid.1", 7)
	paid.License = "PC"
	elsewhere := hub.File{Name: "A.Elsewhere.1.var", Size: 7}
	source := &hubtest.Hub{Resources: []hub.Resource{{ID: 1, Files: []hub.File{
		hubtest.File("A.Small.1", 7), hubtest.File("A.Large.1", 9), hubtest.File("A.Edited.1", 8), hubtest.File("A.Newer.2", 7),
		hubtest.File("A.Needed.1", 7), hubtest.File("A.Broken.1", 50), paid, elsewhere,
	}}}, TakenDown: []string{"A.Gone.1"}}
	files := library(open, map[string][]string{
		"A.Small.1": nil, "A.Large.1": nil, "A.Edited.1": nil, "A.Newer.1": nil, "A.Paid.1": nil, "A.Elsewhere.1": nil, "A.Private.1": nil, "A.Gone.1": nil,
		"A.Needed.1": nil, "A.Broken.1": nil, "B.Scene.1": {"A.Needed.1"},
	})
	for i := range files.Packages {
		pkg := &files.Packages[i]
		pkg.Size = 7
		switch pkg.Meta.PackageName {
		case "Large":
			pkg.Size = 9
		case "Broken":
			pkg.IsCorrupt = true
		}
	}
	catalog := actions.NewCatalog([]actions.Library{files}, nil)

	found, err := NewService(source).FindFreeAgain(context.Background(), catalog, open)
	if err != nil {
		t.Fatal(err)
	}
	if want := []FreeFile{{open + `\A.Large.1.var`, 0, false}, {open + `\A.Needed.1.var`, 1, false}, {open + `\A.Small.1.var`, 0, false}}; !slices.Equal(found.Files, want) {
		t.Errorf("free %v", found.Files)
	}
	if found.OtherCount != 3 || len(found.Replaceable) != 1 || found.Replaceable[0].ID != "A.Broken.1" {
		t.Errorf("%+v", found)
	}
	if !slices.Equal(found.TakenDown, []string{open + `\A.Gone.1.var`}) {
		t.Errorf("taken down %v", found.TakenDown)
	}
	for _, private := range []string{"A.Private.1", "B.Scene.1", "A.Newer.1"} {
		if slices.Contains(source.Asked, private) {
			t.Errorf("%s was sent although the Hub does not list it", private)
		}
	}

	source.IsDown = true
	if found, err := NewService(source).FindFreeAgain(context.Background(), catalog, open); !errors.Is(err, hub.ErrUnreachable) || len(found.Files) != 0 {
		t.Errorf("without an answer: %+v, %v", found, err)
	}
}
