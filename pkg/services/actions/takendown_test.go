package actions

import (
	"slices"
	"testing"

	"yavam/pkg/models"
)

type gone map[string]models.TakenDown

func (g gone) FindTakenDown(key string) (*models.TakenDown, bool) {
	if fact, isGone := g[key]; isGone {
		return &fact, true
	}
	return nil, key != "a.unclear.1"
}

func TestDeletingSaysWhereATakenDownPackageStays(t *testing.T) {
	skin := file{name: "A.Skin.3"}
	cases := map[string]struct {
		main, archive []file
		staysIn       []string
		isNewer       bool
	}{
		"the last copy":              {[]file{skin}, nil, []string{}, false},
		"an older version is no use": {[]file{skin}, []file{{name: "A.Skin.2"}}, []string{}, false},
		"a corrupt copy is no use":   {[]file{skin}, []file{{name: "A.Skin.3", corrupt: true}}, []string{}, false},
		"a copy stays":               {[]file{skin, {name: "A.Skin.4"}}, []file{{name: "A.Skin.3", disabled: true}}, []string{archive}, false},
		"a newer version stays":      {[]file{skin}, []file{{name: "A.Skin.4"}}, []string{archive}, true},
		"a twin stays":               {[]file{skin, {name: "sub/A.Skin.3"}}, nil, []string{mainLibrary}, false},
	}
	request := Request{Mode: Delete, Paths: in(mainLibrary, "A.Skin.3.var"), Targets: []string{mainLibrary}}
	for name, c := range cases {
		catalog := NewCatalog([]Library{libraryOf(mainLibrary, c.main...), libraryOf(archive, c.archive...)}, nil)
		catalog.AddOnlineKnowledge(gone{"a.skin.3": {Source: "VaM Hub", Older: "1"}})
		removal := build(t, catalog, request).Removal
		if len(removal.TakenDown) != 1 || removal.IsOnlineUnknown {
			t.Errorf("%s: %+v", name, removal)
			continue
		}
		if lost := removal.TakenDown[0]; lost.Key != "a.skin.3" || lost.Older != "1" || !slices.Equal(lost.StaysIn, c.staysIn) || lost.IsNewerThere != c.isNewer {
			t.Errorf("%s: %+v", name, lost)
		}
	}
}

func TestALibraryThatWasNeverReadMayHoldACopy(t *testing.T) {
	unread := libraryOf(archive)
	unread.LastScannedAt = 0
	catalog := NewCatalog([]Library{libraryOf(mainLibrary, file{name: "A.Skin.3"}), unread}, nil)
	removal := build(t, catalog, Request{Mode: Delete, Paths: in(mainLibrary, "A.Skin.3.var"), Targets: []string{mainLibrary}}).Removal
	if !slices.Equal(removal.UnreadIn, []string{archive}) {
		t.Errorf("%+v", removal)
	}
}

func TestDeletingAdmitsWhatIsNotKnownOnline(t *testing.T) {
	catalog := NewCatalog([]Library{libraryOf(mainLibrary, file{name: "A.Unclear.1"}, file{name: "A.Broken.1", corrupt: true}, file{name: "A.Here.1"})}, nil)
	catalog.AddOnlineKnowledge(gone{"a.broken.1": {}})
	for name, isUnknown := range map[string]bool{"A.Unclear.1.var": true, "A.Broken.1.var": false, "A.Here.1.var": false} {
		removal := build(t, catalog, Request{Mode: Delete, Paths: in(mainLibrary, name), Targets: []string{mainLibrary}}).Removal
		if removal.IsOnlineUnknown != isUnknown || len(removal.TakenDown) != 0 {
			t.Errorf("%s: %+v", name, removal)
		}
	}
}
