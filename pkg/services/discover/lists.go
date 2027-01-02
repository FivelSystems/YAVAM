package discover

import (
	"cmp"
	"context"
	"errors"
	"slices"
	"strings"
	"sync"

	"yavam/pkg/hub"
	"yavam/pkg/services/actions"
)

const (
	earlyAccessLicense = "PC EA"
	sortByName         = "name"
	maxPagesRemembered = 20000
)

// Excluded is what a query leaves out. The Hub cannot do that, so it is taken out
// of its answers, and a page can hold fewer listings than asked for.
type Excluded struct {
	Words    []string    `json:"words"`
	Creators []string    `json:"creators"`
	Tags     []string    `json:"tags"`
	Types    []string    `json:"types"`
	Prices   []hub.Price `json:"prices"`
	Lists    []List      `json:"lists"`
}

func (e Excluded) coversResource(resource hub.Resource) bool {
	page := factsOf(resource)
	return containsAnyWord(resource.Title+" "+resource.Creator, e.Words) || containsFold(e.Creators, resource.Creator) ||
		containsFold(e.Types, page.ownType) || slices.ContainsFunc(page.tags, func(tag string) bool { return containsFold(e.Tags, tag) }) ||
		slices.Contains(e.Prices, resource.Price())
}

func (e Excluded) coversStanding(listing Listing) bool {
	return listing.NeededBy > 0 && slices.Contains(e.Lists, Missing) || listing.HasUpdate && slices.Contains(e.Lists, Updates)
}

func containsFold(values []string, value string) bool {
	return slices.ContainsFunc(values, func(other string) bool { return strings.EqualFold(other, value) })
}

func containsAnyWord(text string, words []string) bool {
	text = strings.ToLower(text)
	return slices.ContainsFunc(words, func(word string) bool { return word != "" && strings.Contains(text, strings.ToLower(word)) })
}

// priceOfLicense is for files whose page was not looked at.
func priceOfLicense(license string) hub.Price {
	switch {
	case strings.EqualFold(strings.TrimSpace(license), earlyAccessLicense):
		return hub.EarlyAccess
	case actions.IsPaid(license):
		return hub.Paid
	}
	return hub.Free
}

// pageFact is what the package list does not tell about a file.
type pageFact struct {
	ownType string
	tags    []string
}

func factsOf(resource hub.Resource) pageFact {
	fact := pageFact{ownType: hub.OwnType(resource.Type)}
	for _, tag := range strings.Split(resource.Tags, ",") {
		if tag = strings.TrimSpace(tag); tag != "" {
			fact.tags = append(fact.tags, tag)
		}
	}
	return fact
}

// pageFacts remembers them, because each one costs a request.
type pageFacts struct {
	mu    sync.Mutex
	known map[int]pageFact
}

func (p *pageFacts) get(id int) (pageFact, bool) {
	p.mu.Lock()
	defer p.mu.Unlock()
	fact, isKnown := p.known[id]
	return fact, isKnown
}

func (p *pageFacts) set(id int, fact pageFact) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.known == nil || len(p.known) >= maxPagesRemembered {
		p.known = make(map[int]pageFact)
	}
	p.known[id] = fact
}

// learnPages looks up the pages nothing is known about yet.
func (s *Service) learnPages(ctx context.Context, found []candidate) error {
	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	asked := make(map[int]bool)
	var lookups sync.WaitGroup
	for _, entry := range found {
		id := entry.ResourceID
		if _, isKnown := s.pages.get(id); isKnown || asked[id] {
			continue
		}
		asked[id] = true
		lookups.Add(1)
		go func() {
			defer lookups.Done()
			resource, err := s.hub.Resource(ctx, id)
			if err != nil && !errors.Is(err, hub.ErrNotListed) {
				cancel(err)
				return
			}
			s.pages.set(id, factsOf(resource))
		}()
	}
	lookups.Wait()
	return context.Cause(ctx)
}

// browseLists shows packages of the lists made on this computer. They take the same
// filters as a search on the Hub. Only filters that need more than a file name ask
// the Hub about the packages.
func (s *Service) browseLists(ctx context.Context, catalog *actions.Catalog, query Query) (Page, error) {
	found, err := s.candidatesOf(ctx, catalog, query)
	if err != nil {
		return Page{}, err
	}
	slices.SortFunc(found, func(a, b candidate) int {
		byName := cmp.Compare(strings.ToLower(a.FileName), strings.ToLower(b.FileName))
		if query.Sort == sortByName {
			return byName
		}
		return cmp.Or(cmp.Compare(b.users, a.users), byName)
	})

	page := Page{Listings: []Listing{}, Total: len(found), PerPage: query.PerPage}
	start := min((query.Page-1)*query.PerPage, len(found))
	shown := found[start:min(start+query.PerPage, len(found))]
	files, err := s.filesOf(ctx, shown)
	if err != nil {
		return Page{}, err
	}
	for _, entry := range shown {
		file, isKnown := files[strings.ToLower(entry.ID())]
		if !isKnown {
			file = hub.FoundPackage{File: hub.File{Name: entry.FileName}, ResourceID: entry.ResourceID}
		}
		listing := listingOfFile(file)
		listing.Type = s.typeOf(entry)
		page.Listings = append(page.Listings, withStanding(listing, catalog, query.Library))
	}
	return page, nil
}

func (s *Service) candidatesOf(ctx context.Context, catalog *actions.Catalog, query Query) ([]candidate, error) {
	var found []candidate
	listed := make(map[string]bool)
	for _, list := range query.Lists {
		if slices.Contains(query.Excluded.Lists, list) {
			continue
		}
		more, err := s.candidates(ctx, catalog, query.Library, list)
		if err != nil {
			return nil, err
		}
		for _, entry := range more {
			if !listed[entry.FileName] && query.fitsName(entry.FileName) {
				listed[entry.FileName] = true
				found = append(found, entry)
			}
		}
	}
	if query.Price != "" || len(query.Excluded.Prices) > 0 {
		files, err := s.filesOf(ctx, found)
		if err != nil {
			return nil, err
		}
		found = slices.DeleteFunc(found, func(entry candidate) bool {
			price := priceOfLicense(files[strings.ToLower(entry.ID())].License)
			return query.Price != "" && price != query.Price || slices.Contains(query.Excluded.Prices, price)
		})
	}
	return s.fittingPages(ctx, found, query)
}

func (q Query) fitsName(fileName string) bool {
	name := strings.ToLower(fileName)
	creator, _, _ := strings.Cut(name, ".")
	return (q.Creator == "" || strings.EqualFold(creator, q.Creator)) && !containsFold(q.Excluded.Creators, creator) && !containsAnyWord(name, q.Excluded.Words) &&
		!slices.ContainsFunc(strings.Fields(strings.ToLower(q.Text)), func(word string) bool { return !strings.Contains(name, word) })
}

func (s *Service) fittingPages(ctx context.Context, found []candidate, query Query) ([]candidate, error) {
	asksForTags := query.Tag != "" || len(query.Excluded.Tags) > 0
	if !asksForTags && len(query.Types) == 0 && len(query.Excluded.Types) == 0 {
		return found, nil
	}
	unclear := found
	if !asksForTags {
		unclear = slices.DeleteFunc(slices.Clone(found), func(entry candidate) bool { return hub.IsOwnType(entry.ownType) })
	}
	if err := s.learnPages(ctx, unclear); err != nil {
		return nil, err
	}
	return slices.DeleteFunc(found, func(entry candidate) bool {
		ownType := s.typeOf(entry)
		page, _ := s.pages.get(entry.ResourceID)
		return len(query.Types) > 0 && !containsFold(query.Types, ownType) || containsFold(query.Excluded.Types, ownType) ||
			query.Tag != "" && !containsFold(page.tags, query.Tag) ||
			slices.ContainsFunc(page.tags, func(tag string) bool { return containsFold(query.Excluded.Tags, tag) })
	}), nil
}

// typeOf prefers what was found in the package here, unless the Hub has no such
// category. It is "" while nobody asked for the package's page.
func (s *Service) typeOf(entry candidate) string {
	page, _ := s.pages.get(entry.ResourceID)
	if hub.IsOwnType(entry.ownType) || page.ownType == "" {
		return entry.ownType
	}
	return page.ownType
}

func (s *Service) filesOf(ctx context.Context, found []candidate) (map[string]hub.FoundPackage, error) {
	ids := make([]string, len(found))
	for i, entry := range found {
		ids[i] = entry.ID()
	}
	return s.hub.Files(ctx, ids)
}
