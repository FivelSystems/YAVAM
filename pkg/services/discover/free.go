package discover

import (
	"cmp"
	"context"
	"slices"
	"strings"

	"yavam/pkg/hub"
	"yavam/pkg/services/actions"
)

// Replacement is a corrupt file that the Hub has in one piece.
type Replacement struct {
	Path string `json:"filePath"`
	ID   string `json:"id"`
}

// FreeAgain is what a library need not store, because the Hub hands it out for free.
type FreeAgain struct {
	// Paths are healthy packages that nothing depends on, largest first.
	Paths []string `json:"filePaths"`
	// NeededCount is how many more the Hub lists that other packages depend on.
	NeededCount int           `json:"neededCount"`
	Replaceable []Replacement `json:"replaceable"`
}

// FindFreeAgain compares a library with the Hub. The full package list is compared
// on this computer first, so only names the Hub knows anyway are sent to it.
func (s *Service) FindFreeAgain(ctx context.Context, catalog *actions.Catalog, library string) (FreeAgain, error) {
	index, err := s.hub.Index(ctx)
	if err != nil {
		return FreeAgain{}, err
	}
	isListed := func(id string) bool { return hub.IsID(id) && index.Holds(id) }
	unneeded, neededCount := catalog.Unneeded(library, isListed)
	corrupt := slices.DeleteFunc(catalog.CorruptIn(library), func(pkg *actions.Package) bool { return !isListed(actions.OfferID(pkg.FileName)) })

	ids := make([]string, 0, len(unneeded)+len(corrupt))
	for _, pkg := range slices.Concat(unneeded, corrupt) {
		ids = append(ids, actions.OfferID(pkg.FileName))
	}
	files, err := s.hub.Files(ctx, ids)
	if err != nil {
		return FreeAgain{}, err
	}
	offers := make(map[string]actions.Package, len(files))
	for _, offer := range offersOf(files) {
		offers[strings.ToLower(offer.Online.ID)] = offer
	}

	result := FreeAgain{Paths: []string{}, NeededCount: neededCount, Replaceable: []Replacement{}}
	slices.SortStableFunc(unneeded, func(a, b *actions.Package) int { return cmp.Compare(b.Size, a.Size) })
	for _, pkg := range unneeded {
		if offer, isKnown := offers[strings.ToLower(actions.OfferID(pkg.FileName))]; isKnown && pkg.IsSameFree(offer) {
			result.Paths = append(result.Paths, pkg.Path)
		}
	}
	for _, pkg := range corrupt {
		if offer, isKnown := offers[strings.ToLower(actions.OfferID(pkg.FileName))]; isKnown && offer.Online.CanDownload {
			result.Replaceable = append(result.Replaceable, Replacement{Path: pkg.Path, ID: offer.Online.ID})
		}
	}
	return result, nil
}
