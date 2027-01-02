package takendown

import (
	"context"
	"errors"
	"maps"
	"slices"
	"strings"
	"testing"
	"time"

	"yavam/pkg/database"
	"yavam/pkg/hub"
	"yavam/pkg/hub/hubtest"
	"yavam/pkg/models"
)

type memory map[string]database.OnlineSighting

func (m memory) OnlineSightings(string) (map[string]database.OnlineSighting, error) { return m, nil }

func (m memory) RememberOnline(_ string, sightings []database.OnlineSighting) error {
	for _, sighting := range sightings {
		m[strings.ToLower(sighting.ID)] = sighting
	}
	return nil
}

var today = time.Date(2027, 1, 2, 12, 0, 0, 0, time.UTC)

func serviceFor(t *testing.T, source Hub, store memory) *Service {
	t.Helper()
	service := NewService(source, store, func() {})
	service.now = func() time.Time { return today }
	t.Cleanup(service.Close)
	return service
}

// settled asks, waits for the check that starts, and returns what is known then.
func settled(service *Service, ids ...string) Answer {
	service.Ask(ids)
	service.checks.Wait()
	return service.Ask(ids)
}

func page(id int, files ...string) hub.Resource {
	resource := hub.Resource{ID: hub.Number(id)}
	for _, file := range files {
		resource.Files = append(resource.Files, hubtest.File(file, 10))
	}
	return resource
}

func TestWhatCountsAsTakenDown(t *testing.T) {
	longAgo := today.AddDate(0, -3, 0).Unix()
	cases := map[string]struct {
		source hubtest.Hub
		store  memory
		want   *models.TakenDown
	}{
		"still there":                   {hubtest.Hub{Resources: []hub.Resource{page(1, "A.Skin.3")}}, memory{}, nil},
		"never online":                  {hubtest.Hub{Resources: []hub.Resource{page(1, "B.Other.1")}}, memory{}, nil},
		"only older versions were ever": {hubtest.Hub{Resources: []hub.Resource{page(1, "A.Skin.2")}}, memory{}, nil},
		"gone before the first look":    {hubtest.Hub{TakenDown: []string{"A.Skin.3"}}, memory{}, &models.TakenDown{Source: sourceName}},
		"seen and gone":                 {hubtest.Hub{TakenDown: []string{"A.Skin.3"}}, memory{"a.skin.3": {ID: "A.Skin.3", ResourceID: 999, LastSeenAt: longAgo}}, &models.TakenDown{Source: sourceName, LastSeen: longAgo}},
		"not even listed any more":      {hubtest.Hub{}, memory{"a.skin.3": {ID: "A.Skin.3", ResourceID: 999, LastSeenAt: longAgo}}, &models.TakenDown{Source: sourceName, LastSeen: longAgo}},
		"an older one is left":          {hubtest.Hub{TakenDown: []string{"A.Skin.3"}, Resources: []hub.Resource{page(1, "A.Skin.1", "A.Skin.2")}}, memory{}, &models.TakenDown{Source: sourceName, Older: "2"}},
		"a newer one is there":          {hubtest.Hub{TakenDown: []string{"A.Skin.3"}, Resources: []hub.Resource{page(1, "A.Skin.4")}}, memory{}, nil},
		"the newer one is gone as well": {hubtest.Hub{TakenDown: []string{"A.Skin.3", "A.Skin.4"}}, memory{}, &models.TakenDown{Source: sourceName}},
		"its page sells it elsewhere":   {hubtest.Hub{Listed: map[string]int{"A.Skin.3": 5}, Resources: []hub.Resource{page(5)}}, memory{}, nil},
		"its page went back":            {hubtest.Hub{Listed: map[string]int{"A.Skin.3": 5}, Resources: []hub.Resource{page(5, "A.Skin.2")}}, memory{}, &models.TakenDown{Source: sourceName, Older: "2"}},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			answer := settled(serviceFor(t, &c.source, c.store), "A.Skin.3")
			got, isGone := answer.TakenDown["a.skin.3"]
			if !answer.Knows("a.skin.3") || isGone != (c.want != nil) || isGone && got != *c.want {
				t.Errorf("got %+v of %+v", got, answer)
			}
		})
	}
}

func TestOnlyNamesTheSourceKnowsAreSentAndOnlyOnceADay(t *testing.T) {
	source := &hubtest.Hub{Resources: []hub.Resource{page(1, "A.Skin.3")}}
	store := memory{}
	settled(serviceFor(t, source, store), "a.SKIN.3", "My.Secret.1")
	if !slices.Equal(source.Asked, []string{"A.Skin.3"}) || store["a.skin.3"].LastSeenAt != today.Unix() {
		t.Fatalf("asked %v, remembered %+v", source.Asked, store)
	}
	// As after a restart: what was seen today needs no question.
	restarted := serviceFor(t, source, store)
	settled(restarted, "A.Skin.3")
	if len(source.Asked) != 1 {
		t.Errorf("asked again: %v", source.Asked)
	}
	restarted.now = func() time.Time { return today.Add(25 * time.Hour) }
	source.Resources, source.TakenDown = nil, []string{"A.Skin.3"}
	if answer := settled(restarted, "A.Skin.3"); answer.TakenDown["a.skin.3"].LastSeen != today.Unix() {
		t.Errorf("a day later: %+v", answer)
	}
}

func TestNothingIsCalledTakenDownWithoutAnAnswer(t *testing.T) {
	source := &hubtest.Hub{IsDown: true, TakenDown: []string{"A.Skin.3"}}
	service := serviceFor(t, source, memory{"a.skin.3": {ID: "A.Skin.3", LastSeenAt: 5}})
	if answer := service.Ask([]string{"A.Skin.3"}); answer.Gap != Checking {
		t.Errorf("at first: %+v", answer)
	}
	service.checks.Wait()
	if answer := service.Ask([]string{"A.Skin.3"}); answer.Gap != Unreachable || len(answer.TakenDown) != 0 || answer.Knows("a.skin.3") {
		t.Errorf("no answer: %+v", answer)
	}
	source.IsDown = false
	if answer := settled(service, "A.Skin.3"); answer.Gap != Unreachable {
		t.Errorf("asked again at once: %+v", answer)
	}
	service.TryAgain()
	if answer := settled(service, "A.Skin.3"); answer.Gap != NoGap || len(answer.TakenDown) != 1 {
		t.Errorf("after trying again: %+v", answer)
	}
	// An answer older than a day is no answer.
	service.now = func() time.Time { return today.Add(25 * time.Hour) }
	source.IsDown = true
	if answer := settled(service, "A.Skin.3"); answer.Gap != Unreachable || len(answer.TakenDown) != 0 {
		t.Errorf("the next day, offline: %+v", answer)
	}
}

func TestPackagesThatComeLaterAreLookedUp(t *testing.T) {
	source := &hubtest.Hub{TakenDown: []string{"A.Skin.3", "B.Hair.1"}}
	service := serviceFor(t, source, memory{})
	settled(service, "A.Skin.3")
	if answer := service.Ask([]string{"A.Skin.3", "B.Hair.1"}); answer.Gap != NoGap || answer.Knows("b.hair.1") || !answer.Knows("a.skin.3") {
		t.Errorf("while the new one is looked up: %+v", answer)
	}
	service.checks.Wait()
	if answer := service.Ask([]string{"A.Skin.3", "B.Hair.1"}); len(answer.TakenDown) != 2 {
		t.Errorf("afterwards: %+v", answer)
	}
}

type brokenPage struct{ *hubtest.Hub }

func (b brokenPage) Resource(ctx context.Context, id int) (hub.Resource, error) {
	if id == 5 {
		return hub.Resource{}, errors.New("rejected")
	}
	return b.Hub.Resource(ctx, id)
}

func TestAPageWithoutAnAnswerLeavesOnlyItsPackageOpen(t *testing.T) {
	source := brokenPage{&hubtest.Hub{TakenDown: []string{"A.Skin.3"}, Listed: map[string]int{"B.Hair.1": 5}}}
	answer := settled(serviceFor(t, source, memory{}), "A.Skin.3", "B.Hair.1")
	if gone := slices.Collect(maps.Keys(answer.TakenDown)); !slices.Equal(gone, []string{"a.skin.3"}) || answer.Knows("b.hair.1") {
		t.Errorf("%+v", answer)
	}
}
