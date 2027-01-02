package hub

import (
	"context"
	"errors"
	"maps"
	"slices"
	"strings"
	"sync"
	"time"
)

const (
	indexMaxAge  = 24 * time.Hour
	lookupMaxAge = time.Hour
	searchMaxAge = 5 * time.Minute
	// maxLookupsKept bounds the memory a long session of browsing takes.
	maxLookupsKept  = 20000
	maxPagesKept    = 500
	maxSearchesKept = 100
	// retryPause keeps a Hub that is down from being asked at every click.
	retryPause = 10 * time.Second
)

// Catalogue is the application's view of the Hub. It remembers what it was told
// for a while, so that looking at the same package twice asks only once.
type Catalogue struct {
	client     *Client
	downloader *downloader

	indexMu  sync.Mutex // held while the index loads, so that it loads once
	index    *Index
	indexAt  time.Time
	failedAt time.Time
	failure  error

	mu        sync.Mutex
	files     map[string]lookup
	resources map[int]detail
	searches  map[Query]searchResult
}

type searchResult struct {
	Page
	at time.Time
}

type lookup struct {
	FoundPackage
	isKnown bool
	at      time.Time
}

type detail struct {
	Resource
	err error
	at  time.Time
}

// NewCatalogue returns a catalogue that contacts the Hub on first use.
func NewCatalogue() *Catalogue { return newCatalogue(NewClient(), newDownloader()) }

func newCatalogue(client *Client, downloader *downloader) *Catalogue {
	return &Catalogue{client: client, downloader: downloader, files: make(map[string]lookup), resources: make(map[int]detail), searches: make(map[Query]searchResult)}
}

// Search returns one page of resources.
func (c *Catalogue) Search(ctx context.Context, query Query) (Page, error) {
	c.mu.Lock()
	known, isKnown := c.searches[query]
	c.mu.Unlock()
	if isKnown && time.Since(known.at) < searchMaxAge {
		return known.Page, nil
	}
	page, err := c.client.Search(ctx, query)
	if err != nil {
		return Page{}, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.searches) >= maxSearchesKept {
		clear(c.searches)
	}
	c.searches[query] = searchResult{page, time.Now()}
	return page, nil
}

// Resource returns one resource together with its dependencies.
func (c *Catalogue) Resource(ctx context.Context, id int) (Resource, error) {
	c.mu.Lock()
	known, isKnown := c.resources[id]
	c.mu.Unlock()
	if isKnown && time.Since(known.at) < lookupMaxAge {
		return known.Resource, known.err
	}
	resource, err := c.client.Detail(ctx, id)
	if err != nil && !errors.Is(err, ErrNotListed) {
		return Resource{}, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.resources) >= maxPagesKept {
		clear(c.resources)
	}
	c.resources[id] = detail{resource, err, time.Now()}
	return resource, err
}

// Files looks packages up by their exact ids. Unknown ones are left out. The
// result is keyed by lower-case id.
func (c *Catalogue) Files(ctx context.Context, ids []string) (map[string]FoundPackage, error) {
	found, unknown := c.recall(ids)
	ctx, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	var lookups sync.WaitGroup
	var foundMu sync.Mutex
	for batch := range slices.Chunk(unknown, maxPerLookup) {
		lookups.Add(1)
		go func() {
			defer lookups.Done()
			answer, err := c.client.FindPackages(ctx, batch)
			if err != nil {
				cancel(err)
				return
			}
			c.remember(batch, answer)
			foundMu.Lock()
			defer foundMu.Unlock()
			maps.Copy(found, answer)
		}()
	}
	lookups.Wait()
	if err := context.Cause(ctx); err != nil {
		return nil, err
	}
	return found, nil
}

// KnownFiles is Files without asking the Hub anything.
func (c *Catalogue) KnownFiles(ids []string) map[string]FoundPackage {
	found, _ := c.recall(ids)
	return found
}

func (c *Catalogue) recall(ids []string) (found map[string]FoundPackage, unknown []string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	found = make(map[string]FoundPackage, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		key := strings.ToLower(id)
		if seen[key] || !IsID(id) {
			continue
		}
		seen[key] = true
		known, isRemembered := c.files[key]
		switch {
		case !isRemembered || time.Since(known.at) >= lookupMaxAge:
			unknown = append(unknown, id)
		case known.isKnown:
			found[key] = known.FoundPackage
		}
	}
	return found, unknown
}

func (c *Catalogue) remember(asked []string, answer map[string]FoundPackage) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if len(c.files)+len(asked) > maxLookupsKept {
		clear(c.files)
	}
	for _, id := range asked {
		key := strings.ToLower(id)
		file, isKnown := answer[key]
		c.files[key] = lookup{file, isKnown, time.Now()}
	}
}

// Index returns the full package list. It is loaded at most once a day.
func (c *Catalogue) Index(ctx context.Context) (*Index, error) {
	c.indexMu.Lock()
	defer c.indexMu.Unlock()
	if c.index != nil && time.Since(c.indexAt) < indexMaxAge {
		return c.index, nil
	}
	if time.Since(c.failedAt) < retryPause {
		return nil, c.failure
	}
	index, err := c.loadIndex(ctx)
	if err != nil {
		if ctx.Err() == nil {
			c.failedAt, c.failure = time.Now(), err
		}
		return nil, err
	}
	c.index, c.indexAt = index, time.Now()
	return index, nil
}

// TryAgain forgets a recent failure, for when the user asks to.
func (c *Catalogue) TryAgain() {
	c.indexMu.Lock()
	defer c.indexMu.Unlock()
	c.failedAt = time.Time{}
}

func (c *Catalogue) loadIndex(ctx context.Context) (*Index, error) {
	info, err := c.client.Info(ctx)
	if err != nil {
		return nil, err
	}
	return c.client.FetchIndex(ctx, info.LastUpdate)
}
