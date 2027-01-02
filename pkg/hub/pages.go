package hub

import (
	"fmt"
	"net/url"
	"slices"
	"strings"
)

// iconAddress is where the Hub keeps the picture of a resource, in folders of a
// thousand each.
const (
	iconAddress   = "https://1424104733.rsc.cdn77.org/data/resource_icons/%d/%d.jpg"
	iconsInFolder = 1000
)

// PageURL is the address of a resource's page on the Hub.
func PageURL(resourceID int) string {
	return fmt.Sprintf("https://%s/resources/%d", hubHost, resourceID)
}

// PictureURL is the address of a resource's picture, for when only its id is known.
func PictureURL(resourceID int) string {
	return fmt.Sprintf(iconAddress, resourceID/iconsInFolder, resourceID)
}

// Picture is the address of the resource's picture, or "" if it is somewhere
// YAVAM does not load pictures from.
func (r Resource) Picture() string {
	address, err := url.Parse(r.ImageURL)
	if err != nil || checkDownloadURL(address) != nil {
		return ""
	}
	return r.ImageURL
}

// Declared returns the ids a package file of this resource depends on, as its
// creator wrote them.
func (r Resource) Declared(family string) []string {
	groups := r.Dependencies
	for key, group := range groups {
		if strings.EqualFold(key, family) {
			groups = DependencyGroups{key: group}
			break
		}
	}
	ids, seen := []string{}, make(map[string]bool)
	for _, group := range groups {
		for _, dependency := range group {
			if key := strings.ToLower(dependency.ID); !seen[key] {
				seen[key] = true
				ids = append(ids, dependency.ID)
			}
		}
	}
	return ids
}

// Price is what the Hub asks for a resource.
type Price string

const (
	Free        Price = "free"
	Paid        Price = "paid"
	EarlyAccess Price = "early-access"
)

var prices = map[Price]string{Free: "Free", Paid: "Paid", EarlyAccess: "Paid Early-Access"}

// Price is free for anything that is not known to be sold.
func (r Resource) Price() Price {
	for price, category := range prices {
		if r.Category == category {
			return price
		}
	}
	return Free
}

// CategoryOf is the Hub's word for a price, or "" for any.
func CategoryOf(price Price) string { return prices[price] }

// types pairs the categories YAVAM gives to packages with those of the Hub.
var types = []struct{ own, hub string }{
	{"Look", "Looks"}, {"Scene", "Scenes"}, {"Clothing", "Clothing"}, {"Hair", "Hairstyles"}, {"Pose", "Poses"},
	{"Asset", "Assets + Accessories"}, {"Plugin", "Plugins + Scripts"}, {"Morph", "Morphs"}, {"Skin", "Skins"},
	{"Texture", "Textures"}, {"Sound", "Audio"}, {"Environment", "Environments"}, {"Animation", "Mocap + Animation"},
}

// OwnType is YAVAM's name for a Hub type. Types without one keep the Hub's.
func OwnType(hubType string) string {
	for _, pair := range types {
		if pair.hub == hubType {
			return pair.own
		}
	}
	return hubType
}

// IsOwnType reports whether the Hub has a category of YAVAM too.
func IsOwnType(ownType string) bool {
	return slices.ContainsFunc(types, func(pair struct{ own, hub string }) bool { return pair.own == ownType })
}

// HubType is the Hub's name for a category of YAVAM, in any case.
func HubType(ownType string) string {
	for _, pair := range types {
		if strings.EqualFold(pair.own, ownType) || strings.EqualFold(pair.hub, ownType) {
			return pair.hub
		}
	}
	return ownType
}

// HubTypes writes several categories the way the Hub takes them. It matches nothing
// when there is a space after the comma.
func HubTypes(ownTypes []string) string {
	names := make([]string, len(ownTypes))
	for i, ownType := range ownTypes {
		names[i] = HubType(ownType)
	}
	return strings.Join(names, ",")
}

// Sorts are the orders the Hub knows, by the names YAVAM uses.
var Sorts = map[string]string{
	"newest": "Latest Update", "hot": "Hot Picks", "trending": "Trending Downloads",
	"downloads": "Downloads", "rating": "Rating", "name": "A-Z",
}
