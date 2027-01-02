package takendown

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"sync"
	"time"

	"yavam/pkg/database"
	"yavam/pkg/hub"
	"yavam/pkg/models"
)

// The only source there is so far.
const (
	sourceID   = "vam-hub"
	sourceName = "VaM Hub"
)

// look is one comparison of packages with the source.
type look struct {
	hub        Hub
	now        time.Time
	remembered map[string]database.OnlineSighting

	takenDown map[string]models.TakenDown
	checked   map[string]bool
	sightings []database.OnlineSighting
}

// absent is a version the source had once and does not have now.
type absent struct {
	id, key, family string
	version         int
	resourceID      int
	lastSeen        int64
	older           int
}

func keyOf(id string) string { return strings.ToLower(id) }

// split returns "creator.name" in lower case with the version.
func split(id string) (family string, version int, ok bool) {
	dot := strings.LastIndex(id, ".")
	if dot < 0 {
		return "", 0, false
	}
	version, err := strconv.Atoi(id[dot+1:])
	return keyOf(id[:dot]), version, err == nil
}

// run sends the source only names that it knows already.
func (l *look) run(ctx context.Context, ids []string) error {
	l.takenDown, l.checked = make(map[string]models.TakenDown), make(map[string]bool, len(ids))
	index, err := l.hub.Index(ctx)
	if err != nil {
		return err
	}
	had := make(map[string]database.OnlineSighting)
	var unsure []string
	for _, id := range ids {
		key := keyOf(id)
		l.checked[key] = true
		sighting, isRemembered := l.remembered[key]
		entry, isListed := index.Entry(id)
		if !isRemembered && !isListed || !hub.IsID(id) {
			continue
		}
		if isListed {
			sighting.ID, sighting.ResourceID = entry.ID(), entry.ResourceID
		}
		if l.isRecent(sighting) {
			continue
		}
		if _, isNoted := had[key]; !isNoted {
			had[key] = sighting
			unsure = append(unsure, sighting.ID)
		}
	}
	files, err := l.hub.Files(ctx, unsure)
	if err != nil {
		return err
	}
	var gone []*absent
	for key, sighting := range had {
		if file, isThere := files[key]; isThere {
			sighting.ResourceID, sighting.LastSeenAt = file.ResourceID, l.now.Unix()
		} else if family, version, ok := split(sighting.ID); ok {
			gone = append(gone, &absent{id: sighting.ID, key: key, family: family, version: version, resourceID: sighting.ResourceID, lastSeen: sighting.LastSeenAt})
		}
		l.sightings = append(l.sightings, sighting)
	}
	if gone, err = l.withoutNewer(ctx, index, gone); err != nil {
		return err
	}
	l.judge(ctx, gone)
	return ctx.Err()
}

func (l *look) isRecent(sighting database.OnlineSighting) bool {
	age := l.now.Sub(time.Unix(sighting.LastSeenAt, 0))
	return age >= 0 && age < answerMaxAge
}

// withoutNewer leaves out versions that are only out of date, and notes the newest older
// version of the others.
func (l *look) withoutNewer(ctx context.Context, index *hub.Index, gone []*absent) ([]*absent, error) {
	var versions []string
	for _, pkg := range gone {
		versions = append(versions, index.Versions(pkg.family)...)
	}
	files, err := l.hub.Files(ctx, versions)
	if err != nil {
		return nil, err
	}
	newest := make(map[string]int)
	for id := range files {
		if family, version, ok := split(id); ok {
			newest[family] = max(newest[family], version)
		}
	}
	var left []*absent
	for _, pkg := range gone {
		if newest[pkg.family] <= pkg.version {
			pkg.older = newest[pkg.family]
			left = append(left, pkg)
		}
	}
	return left, nil
}

// judge looks at the pages of the packages. While a page exists the package is not taken
// down, even if it is sold or kept elsewhere, unless the page went back to an older
// version. If a page gives no answer, nothing is said about its package.
func (l *look) judge(ctx context.Context, gone []*absent) {
	var mu sync.Mutex
	var pages sync.WaitGroup
	for _, pkg := range gone {
		pages.Add(1)
		go func() {
			defer pages.Done()
			isGone, err := l.isGone(ctx, pkg)
			mu.Lock()
			defer mu.Unlock()
			switch {
			case err != nil:
				delete(l.checked, pkg.key)
			case isGone:
				fact := models.TakenDown{Source: sourceName, LastSeen: pkg.lastSeen}
				if pkg.older > 0 {
					fact.Older = strconv.Itoa(pkg.older)
				}
				l.takenDown[pkg.key] = fact
			}
		}()
	}
	pages.Wait()
}

func (l *look) isGone(ctx context.Context, pkg *absent) (bool, error) {
	if pkg.resourceID == 0 {
		return true, nil
	}
	page, err := l.hub.Resource(ctx, pkg.resourceID)
	if errors.Is(err, hub.ErrNotListed) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	hasOlder := false
	for _, file := range page.Files {
		family, version, ok := split(file.ID())
		if !ok || family != pkg.family {
			continue
		}
		if version >= pkg.version {
			return false, nil
		}
		hasOlder = true
		pkg.older = max(pkg.older, version)
	}
	return hasOlder, nil
}
