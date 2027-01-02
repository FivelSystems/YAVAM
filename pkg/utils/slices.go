package utils

import "slices"

// Every reports whether all items pass.
func Every[Item any](items []Item, passes func(Item) bool) bool {
	return !slices.ContainsFunc(items, func(item Item) bool { return !passes(item) })
}
