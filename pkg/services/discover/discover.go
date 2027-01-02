// Package discover shows what the Virt-A-Mate Hub has, next to what the libraries
// already hold. Comparing happens on this computer: the Hub only sees searches and
// the names of packages that are looked at or downloaded.
package discover

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"
	"sync"

	"yavam/pkg/hub"
	"yavam/pkg/services/actions"
)

const (
	maxPerPage    = 100
	maxTextLength = 200
	// pagePrefix marks listings without a package file, which only have a page.
	pagePrefix = "page-"
)

// ErrUnknownPackage is returned for ids the Hub does not know.
var ErrUnknownPackage = errors.New("the Hub does not know this package")

// List is where the shown packages come from.
type List string

const (
	// Missing are packages the open library depends on and no library has.
	Missing List = "missing"
	// Updates are newer versions of packages in the open library.
	Updates List = "updates"
)

// Query is what someone is looking for.
type Query struct {
	// Library is the open one, which everything is compared with.
	Library string `json:"library"`
	// Lists narrow it down to packages of any of them. Empty means the whole Hub.
	Lists   []List `json:"lists"`
	Text    string `json:"text"`
	Creator string `json:"creator"`
	Tag     string `json:"tag"`
	// Types are categories, any of which may match.
	Types    []string  `json:"types"`
	Price    hub.Price `json:"price"`
	Excluded Excluded  `json:"excluded"`
	Sort     string    `json:"sort"`
	Page     int       `json:"page"`
	PerPage  int       `json:"perPage"`
}

// Listing is one package file on the Hub, or a page that has none.
type Listing struct {
	ID          string    `json:"id"`
	FileName    string    `json:"fileName"`
	Title       string    `json:"title"`
	TagLine     string    `json:"tagLine"`
	Creator     string    `json:"creator"`
	Version     string    `json:"version"`
	Type        string    `json:"type"`
	LicenseType string    `json:"licenseType"`
	Size        int64     `json:"size"`
	ImageURL    string    `json:"imageUrl"`
	ResourceID  int       `json:"resourceId"`
	PageURL     string    `json:"pageUrl"`
	Price       hub.Price `json:"price"`
	// CanDownload is false for what only its creator hands out, on another site.
	CanDownload bool  `json:"canDownload"`
	Downloads   int   `json:"downloads"`
	UpdatedAt   int64 `json:"updatedAt"` // Unix seconds
	actions.Standing
}

// Page is one page of listings.
type Page struct {
	Listings []Listing `json:"listings"`
	Total    int       `json:"total"`
	PerPage  int       `json:"perPage"`
}

// Needed is something a package depends on, and where it can be had.
type Needed struct {
	Declared string `json:"declared"`
	Creator  string `json:"creator"`
	Name     string `json:"packageName"`
	// Path and Library are set for packages that are here already.
	Path    string `json:"filePath"`
	Library string `json:"library"`
	// ID, Size, ImageURL and CanDownload describe what the Hub has otherwise.
	ID          string `json:"id"`
	Size        int64  `json:"size"`
	ImageURL    string `json:"imageUrl"`
	CanDownload bool   `json:"canDownload"`
	// IsOtherVersion is set when only a different version than asked for exists.
	IsOtherVersion bool `json:"isOtherVersion"`
}

// Detail is a listing with what it depends on and what waits for it.
type Detail struct {
	Listing
	Dependencies []Needed        `json:"dependencies"`
	MissingFor   []*actions.User `json:"missingFor"`
}

// Counts says how much the open library could get.
type Counts struct {
	Missing int `json:"missing"`
	Updates int `json:"updates"`
}

// Hub is what the service needs of hub.Catalogue.
type Hub interface {
	Search(ctx context.Context, query hub.Query) (hub.Page, error)
	Resource(ctx context.Context, id int) (hub.Resource, error)
	Files(ctx context.Context, ids []string) (map[string]hub.FoundPackage, error)
	KnownFiles(ids []string) map[string]hub.FoundPackage
	Index(ctx context.Context) (*hub.Index, error)
}

// Service answers questions about online packages.
type Service struct {
	hub   Hub
	pages pageFacts
}

func NewService(source Hub) *Service { return &Service{hub: source} }

// Browse returns one page of what the query matches.
func (s *Service) Browse(ctx context.Context, catalog *actions.Catalog, query Query) (Page, error) {
	query.PerPage = min(max(query.PerPage, 1), maxPerPage)
	query.Page = max(query.Page, 1)
	query.Text = query.Text[:min(len(query.Text), maxTextLength)]
	if len(query.Lists) > 0 {
		return s.browseLists(ctx, catalog, query)
	}
	sort, isKnown := hub.Sorts[query.Sort]
	if !isKnown {
		sort = hub.Sorts["newest"]
	}
	found, err := s.hub.Search(ctx, hub.Query{
		Text: query.Text, Creator: query.Creator, Tag: query.Tag, Type: hub.HubTypes(query.Types),
		Category: hub.CategoryOf(query.Price), Sort: sort, Page: query.Page, PerPage: query.PerPage,
	})
	if err != nil {
		return Page{}, err
	}
	page := Page{Listings: []Listing{}, Total: int(found.Pagination.TotalFound), PerPage: query.PerPage}
	seen := make(map[string]bool)
	for _, resource := range found.Resources {
		if query.Excluded.coversResource(resource) {
			continue
		}
		for _, listing := range listingsOf(resource) {
			key := strings.ToLower(listing.ID)
			if seen[key] {
				continue
			}
			seen[key] = true
			if listing = withStanding(listing, catalog, query.Library); !query.Excluded.coversStanding(listing) {
				page.Listings = append(page.Listings, listing)
			}
		}
	}
	return page, nil
}

func withStanding(listing Listing, catalog *actions.Catalog, library string) Listing {
	listing.Standing = actions.Standing{InstalledIn: []string{}}
	if listing.FileName != "" {
		listing.Standing = catalog.StandingOf(listing.ID, library)
	}
	return listing
}

// listingsOf returns a listing for every package file of a resource.
func listingsOf(resource hub.Resource) []Listing {
	base := Listing{
		ID: pagePrefix + strconv.Itoa(int(resource.ID)), Title: resource.Title, TagLine: resource.TagLine,
		Creator: resource.Creator, Version: resource.Version, Type: hub.OwnType(resource.Type),
		ImageURL: resource.Picture(), ResourceID: int(resource.ID), PageURL: hub.PageURL(int(resource.ID)), Price: resource.Price(),
		Downloads: int(resource.DownloadCount), UpdatedAt: int64(resource.LastUpdate),
	}
	var listings []Listing
	for _, file := range resource.Files {
		if !hub.IsID(file.ID()) {
			continue
		}
		listing := base
		listing.describeFile(file)
		listing.CanDownload = bool(resource.Downloadable) && file.IsOffered()
		if len(resource.Files) == 1 && resource.Title != "" {
			listing.Title = resource.Title
		}
		listings = append(listings, listing)
	}
	if len(listings) == 0 {
		return []Listing{base}
	}
	return listings
}

func (l *Listing) describeFile(file hub.File) {
	offer := actions.NewOffer(file.Name, 0, "", false)
	l.ID, l.FileName, l.Creator, l.Version = offer.Online.ID, file.Name, offer.Creator, offer.Version
	l.Title, l.Size, l.LicenseType = offer.Name, int64(file.Size), file.License
}

// candidate is a package of the two lists made on this computer.
type candidate struct {
	hub.IndexEntry
	users   int
	ownType string
}

// offered returns the package list without those files that pick would take although
// the Hub took them down, and what it says about the picked ones. Where the picked
// version is gone, pick sees the ones that are left.
func (s *Service) offered(ctx context.Context, pick func(index *hub.Index) []string) (*hub.Index, map[string]hub.FoundPackage, error) {
	index, err := s.hub.Index(ctx)
	if err != nil {
		return nil, nil, err
	}
	files, err := s.hub.Files(ctx, pick(index))
	if err != nil {
		return nil, nil, err
	}
	var versions []string
	for _, id := range pick(index) {
		if _, isKnown := files[strings.ToLower(id)]; !isKnown {
			versions = append(versions, index.Versions(familyOf(id))...)
		}
	}
	if len(versions) == 0 {
		return index, files, nil
	}
	others, err := s.hub.Files(ctx, versions)
	if err != nil {
		return nil, nil, err
	}
	gone := make(map[string]bool)
	for _, id := range versions {
		if _, isKnown := others[strings.ToLower(id)]; !isKnown {
			gone[strings.ToLower(id)] = true
		}
	}
	maps.Copy(files, others)
	return index.Without(gone), files, nil
}

func (s *Service) candidates(ctx context.Context, catalog *actions.Catalog, library string, list List) ([]candidate, error) {
	index, files, err := s.offered(ctx, func(index *hub.Index) []string {
		var ids []string
		for _, entry := range candidatesIn(index, catalog, library, list) {
			ids = append(ids, entry.ID())
		}
		return ids
	})
	if err != nil {
		return nil, err
	}
	found := candidatesIn(index, catalog, library, list)
	for i := range found {
		// The list can name a page the file has moved away from.
		found[i].ResourceID = files[strings.ToLower(found[i].ID())].ResourceID
	}
	return found, nil
}

func candidatesIn(index *hub.Index, catalog *actions.Catalog, library string, list List) []candidate {
	var found []candidate
	switch list {
	case Missing:
		seen := make(map[string]bool)
		for _, need := range catalog.MissingFrom(library) {
			for _, declared := range need.Declared {
				entry, match := index.Resolve(declared)
				if match != hub.NotFound && !seen[entry.FileName] {
					seen[entry.FileName] = true
					found = append(found, candidate{IndexEntry: entry, users: need.Users})
				}
			}
		}
	case Updates:
		for _, held := range catalog.NewestIn(library) {
			if entry, isKnown := index.Newest(held.Family()); isKnown && entry.Version > held.VersionNumber() {
				found = append(found, candidate{IndexEntry: entry, ownType: held.Type})
			}
		}
	}
	return found
}

// Counts compares the open library with the full package list of the Hub, and asks the
// Hub whether it still has what that finds.
func (s *Service) Counts(ctx context.Context, catalog *actions.Catalog, library string) (Counts, error) {
	missing, err := s.candidates(ctx, catalog, library, Missing)
	if err != nil {
		return Counts{}, err
	}
	updates, err := s.candidates(ctx, catalog, library, Updates)
	return Counts{Missing: len(missing), Updates: len(updates)}, err
}

// listingOfFile describes a file whose page was not looked at.
func listingOfFile(file hub.FoundPackage) Listing {
	listing := Listing{
		ResourceID: file.ResourceID, PageURL: hub.PageURL(file.ResourceID), ImageURL: hub.PictureURL(file.ResourceID),
		CanDownload: file.IsOffered(),
	}
	listing.Price = priceOfLicense(file.License)
	listing.describeFile(file.File)
	return listing
}

// Detail returns everything about one listing.
func (s *Service) Detail(ctx context.Context, catalog *actions.Catalog, library, id string) (Detail, error) {
	listing, resource, err := s.find(ctx, id)
	if err != nil {
		return Detail{}, err
	}
	detail := Detail{Listing: withStanding(listing, catalog, library), Dependencies: []Needed{}, MissingFor: []*actions.User{}}
	if listing.FileName == "" {
		return detail, nil
	}
	detail.MissingFor = catalog.UsersMissing(listing.ID, library)
	detail.Dependencies, err = s.whereabouts(ctx, catalog, resource.Declared(familyOf(listing.ID)), library, true)
	return detail, err
}

func familyOf(id string) string { return id[:max(strings.LastIndex(id, "."), 0)] }

// find looks a listing up by its id. A package whose page was removed can still
// be had as a file.
func (s *Service) find(ctx context.Context, id string) (Listing, hub.Resource, error) {
	if number, isPage := strings.CutPrefix(id, pagePrefix); isPage {
		resourceID, err := strconv.Atoi(number)
		if err != nil {
			return Listing{}, hub.Resource{}, ErrUnknownPackage
		}
		resource, err := s.hub.Resource(ctx, resourceID)
		if errors.Is(err, hub.ErrNotListed) {
			return Listing{}, hub.Resource{}, ErrUnknownPackage
		}
		if err != nil {
			return Listing{}, hub.Resource{}, err
		}
		resource.Files = nil
		return listingsOf(resource)[0], resource, nil
	}

	files, err := s.hub.Files(ctx, []string{id})
	if err != nil {
		return Listing{}, hub.Resource{}, err
	}
	file, isKnown := files[strings.ToLower(id)]
	if !isKnown {
		return Listing{}, hub.Resource{}, fmt.Errorf("%s: %w", id, ErrUnknownPackage)
	}
	resource, err := s.hub.Resource(ctx, file.ResourceID)
	if err != nil && !errors.Is(err, hub.ErrNotListed) {
		return Listing{}, hub.Resource{}, err
	}
	if err == nil {
		for _, listing := range listingsOf(resource) {
			if strings.EqualFold(listing.ID, id) {
				return listing, resource, nil
			}
		}
	}
	return listingOfFile(file), resource, nil
}

// whereabouts says where each dependency is, or could be had. Without isOnline
// only the libraries are searched.
func (s *Service) whereabouts(ctx context.Context, catalog *actions.Catalog, declared []string, library string, isOnline bool) ([]Needed, error) {
	needs := make([]Needed, 0, len(declared))
	var lacking []int // positions of what is not here
	for _, id := range declared {
		offer := actions.NewOffer(id, 0, "", false)
		need := Needed{Declared: id, Creator: offer.Creator, Name: offer.Name}
		held, isFit := catalog.Holder(id, library)
		if held != nil {
			need.Path, need.Library, need.Name, need.Creator, need.Size = held.Path, held.Library, held.Name, held.Creator, held.Size
			need.IsOtherVersion = !isFit
		} else if isOnline {
			lacking = append(lacking, len(needs))
		}
		needs = append(needs, need)
	}
	if len(lacking) == 0 {
		return needs, nil
	}
	wanted := make([]string, len(lacking))
	for i, position := range lacking {
		wanted[i] = needs[position].Declared
	}
	index, files, err := s.offered(ctx, resolving(wanted))
	if err != nil {
		return nil, err
	}
	for _, position := range lacking {
		need := &needs[position]
		entry, match := index.Resolve(need.Declared)
		if file, isKnown := files[strings.ToLower(entry.ID())]; match != hub.NotFound && isKnown {
			need.IsOtherVersion = match == hub.OtherVersion
			// The index keeps declared names in lower case; the Hub knows the spelling.
			offer := actions.NewOffer(file.Name, 0, "", false)
			need.Creator, need.Name = offer.Creator, offer.Name
			need.ID, need.Size, need.ImageURL, need.CanDownload = file.ID(), int64(file.Size), hub.PictureURL(file.ResourceID), file.IsOffered()
		}
	}
	return needs, nil
}

// resolving picks the files that fit what packages declare.
func resolving(declared []string) func(index *hub.Index) []string {
	return func(index *hub.Index) []string {
		var ids []string
		for _, id := range declared {
			if entry, match := index.Resolve(id); match != hub.NotFound {
				ids = append(ids, entry.ID())
			}
		}
		return ids
	}
}

// FindMissing says where the dependencies can be had that a package's own library
// lacks. Without isOnline nothing leaves this computer.
func (s *Service) FindMissing(ctx context.Context, catalog *actions.Catalog, path string, isOnline bool) ([]Needed, error) {
	declared, library := catalog.LackedBy(path)
	return s.whereabouts(ctx, catalog, declared, library, isOnline)
}

// Offers describes the packages with these ids so that they can be planned with,
// together with what the Hub has of their dependencies.
func (s *Service) Offers(ctx context.Context, catalog *actions.Catalog, ids []string, withDependencies bool) ([]actions.Package, error) {
	files, err := s.hub.Files(ctx, ids)
	if err != nil {
		return nil, err
	}
	offers := offersOf(files)
	if !withDependencies || len(offers) == 0 {
		return offers, nil
	}
	declared, err := s.declaredBy(ctx, offers)
	if err != nil {
		return nil, err
	}
	var wanted []string
	for i := range offers {
		offers[i] = offers[i].WithDependencies(declared[i])
		for _, id := range declared[i] {
			if _, isFit := catalog.Holder(id, ""); !isFit {
				wanted = append(wanted, id)
			}
		}
	}
	if len(wanted) == 0 {
		return offers, nil
	}
	index, known, err := s.offered(ctx, resolving(wanted))
	if err != nil {
		return nil, err
	}
	dependencies := make(map[string]hub.FoundPackage)
	for _, id := range resolving(wanted)(index) {
		key := strings.ToLower(id)
		if _, isPicked := files[key]; !isPicked {
			dependencies[key] = known[key]
		}
	}
	return append(offers, offersOf(dependencies)...), nil
}

// LookUp asks the Hub about those of the packages that it lists, so that KnownOffers
// has them. The names of others are not sent.
func (s *Service) LookUp(ctx context.Context, ids []string) error {
	index, err := s.hub.Index(ctx)
	if err != nil {
		return err
	}
	_, err = s.hub.Files(ctx, slices.DeleteFunc(slices.Clone(ids), func(id string) bool { return !hub.IsID(id) || !index.Holds(id) }))
	return err
}

// KnownOffers are the offers that are known without asking the Hub.
func (s *Service) KnownOffers(ids []string) []actions.Package { return offersOf(s.hub.KnownFiles(ids)) }

func offersOf(files map[string]hub.FoundPackage) []actions.Package {
	offers := make([]actions.Package, 0, len(files))
	for _, file := range files {
		offer := actions.NewOffer(file.Name, file.ResourceID, hub.PictureURL(file.ResourceID), file.IsOffered())
		offer.Size, offer.LicenseType = int64(file.Size), file.License
		offers = append(offers, offer)
	}
	return offers
}

// declaredBy looks at the pages of the offers for what they depend on. The client
// limits how many are loaded at once.
func (s *Service) declaredBy(ctx context.Context, offers []actions.Package) ([][]string, error) {
	declared := make([][]string, len(offers))
	failures := make([]error, len(offers))
	var pages sync.WaitGroup
	for i, offer := range offers {
		pages.Add(1)
		go func() {
			defer pages.Done()
			resource, err := s.hub.Resource(ctx, offer.Online.ResourceID)
			if err != nil && !errors.Is(err, hub.ErrNotListed) {
				failures[i] = err
				return
			}
			declared[i] = resource.Declared(offer.Creator + "." + offer.Name)
		}()
	}
	pages.Wait()
	return declared, errors.Join(failures...)
}
