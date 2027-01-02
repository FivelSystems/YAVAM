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
	// Files are healthy packages, largest first.
	Files []FreeFile `json:"files"`
	// OtherCount is how many more the Hub has, but not as the very same free file.
	OtherCount int `json:"otherCount"`
	// TakenDown are files the Hub still names in its list but does not have any more.
	TakenDown   []string      `json:"takenDown"`
	Replaceable []Replacement `json:"replaceable"`
}

// FreeFile is a package that can be downloaded again.
type FreeFile struct {
	Path string `json:"filePath"`
	// UserCount is how many packages of any library depend on it.
	UserCount int `json:"userCount"`
	// IsUsedByOwnFiles is true if a scene, look or preset of the user would miss it.
	IsUsedByOwnFiles bool `json:"isUsedByOwnFiles"`
}

// FindFreeAgain compares a library with the Hub. The full package list is compared
// on this computer first, so only names the Hub knows anyway are sent to it.
func (s *Service) FindFreeAgain(ctx context.Context, catalog *actions.Catalog, library string) (FreeAgain, error) {
	index, err := s.hub.Index(ctx)
	if err != nil {
		return FreeAgain{}, err
	}
	isListed := func(id string) bool { return hub.IsID(id) && index.Holds(id) }
	obtainable := catalog.Obtainable(library, isListed)
	corrupt := slices.DeleteFunc(catalog.CorruptIn(library), func(pkg *actions.Package) bool { return !isListed(actions.OfferID(pkg.FileName)) })

	ids := make([]string, 0, len(obtainable)+len(corrupt))
	for _, pkg := range obtainable {
		ids = append(ids, actions.OfferID(pkg.FileName))
	}
	for _, pkg := range corrupt {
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

	result := FreeAgain{Files: []FreeFile{}, TakenDown: []string{}, Replaceable: []Replacement{}}
	slices.SortStableFunc(obtainable, func(a, b actions.Obtainable) int { return cmp.Compare(b.Size, a.Size) })
	for _, pkg := range obtainable {
		offer, isKnown := offers[strings.ToLower(actions.OfferID(pkg.FileName))]
		switch {
		case !isKnown:
			result.TakenDown = append(result.TakenDown, pkg.Path)
		case pkg.IsSameFree(offer):
			result.Files = append(result.Files, FreeFile{Path: pkg.Path, UserCount: pkg.UserCount, IsUsedByOwnFiles: pkg.IsUsedByOwnFiles})
		default:
			result.OtherCount++
		}
	}
	for _, pkg := range corrupt {
		if offer, isKnown := offers[strings.ToLower(actions.OfferID(pkg.FileName))]; isKnown && offer.Online.CanDownload {
			result.Replaceable = append(result.Replaceable, Replacement{Path: pkg.Path, ID: offer.Online.ID})
		}
	}
	return result, nil
}
