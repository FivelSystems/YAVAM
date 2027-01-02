package database

import "testing"

func TestALaterLookNeverErasesWhenAPackageWasSeen(t *testing.T) {
	db := tempDB(t)
	for _, sighting := range []OnlineSighting{{ID: "A.Skin.1", ResourceID: 7, LastSeenAt: 100}, {ID: "a.skin.1"}, {ID: "A.Hair.2"}} {
		if err := db.RememberOnline("hub", []OnlineSighting{sighting}); err != nil {
			t.Fatal(err)
		}
	}
	remembered, err := db.OnlineSightings("hub")
	if err != nil {
		t.Fatal(err)
	}
	if len(remembered) != 2 || remembered["a.skin.1"] != (OnlineSighting{"A.Skin.1", 7, 100}) || remembered["a.hair.2"] != (OnlineSighting{ID: "A.Hair.2"}) {
		t.Errorf("%+v", remembered)
	}
	if other, err := db.OnlineSightings("another"); err != nil || len(other) != 0 {
		t.Errorf("another source: %+v, %v", other, err)
	}
}
