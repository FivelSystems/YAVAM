package hub

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

const (
	defaultIndexURL = "https://s3cdn.virtamate.com/data/packages.json"
	maxIndexBytes   = 64 << 20
	latestVersion   = "latest"
	minimumPrefix   = "min"
	packageSuffix   = ".var"
)

// Index is the Hub's full list of package files. It still names some that were taken
// down, so an entry does not prove that the file can be had. Looking a package up in it
// happens locally, so the Hub never learns which packages a library contains.
type Index struct {
	families map[string][]IndexEntry
	size     int
}

// IndexEntry is one package file known to the Hub.
type IndexEntry struct {
	FileName   string
	ResourceID int
	Version    int
}

// ID is the file name without its suffix.
func (e IndexEntry) ID() string { return strings.TrimSuffix(e.FileName, packageSuffix) }

// Match says how well an IndexEntry satisfies a dependency.
type Match int

const (
	// NotFound means the Hub has no version of the package.
	NotFound Match = iota
	// OtherVersion means only versions other than the requested one exist.
	OtherVersion
	// Satisfied means the entry is what the dependency asks for.
	Satisfied
)

// FetchIndex downloads the full package list, several megabytes in size.
// version is Info.LastUpdate and avoids a stale cached copy.
func (c *Client) FetchIndex(ctx context.Context, version Number) (*Index, error) {
	address := defaultIndexURL + "?" + strconv.FormatInt(int64(version), 10)
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return nil, fmt.Errorf("create hub index request: %w", err)
	}
	content, err := c.read(request, maxIndexBytes)
	if err != nil {
		return nil, fmt.Errorf("hub index: %w", err)
	}
	return ParseIndex(content)
}

// ParseIndex reads the list as the Hub publishes it: file names with resource ids.
func ParseIndex(content []byte) (*Index, error) {
	var files map[string]Number
	if err := json.Unmarshal(content, &files); err != nil {
		return nil, fmt.Errorf("%w: unreadable hub index: %w", ErrUnreachable, err)
	}
	index := &Index{families: make(map[string][]IndexEntry)}
	for fileName, resourceID := range files {
		id := strings.TrimSuffix(fileName, packageSuffix)
		family, versionText := splitVersion(id)
		version, err := strconv.Atoi(versionText)
		if err != nil || !IsID(id) {
			continue
		}
		index.families[family] = append(index.families[family], IndexEntry{FileName: fileName, ResourceID: int(resourceID), Version: version})
		index.size++
	}
	return index, nil
}

// Len returns the number of package files in the index.
func (i *Index) Len() int { return i.size }

// Newest returns the highest version of a family such as "creator.name".
func (i *Index) Newest(family string) (IndexEntry, bool) {
	versions := i.families[strings.ToLower(family)]
	if len(versions) == 0 {
		return IndexEntry{}, false
	}
	newest := versions[0]
	for _, entry := range versions[1:] {
		if entry.Version > newest.Version {
			newest = entry
		}
	}
	return newest, true
}

// Versions returns the ids of every version of a family.
func (i *Index) Versions(family string) []string {
	var ids []string
	for _, entry := range i.families[strings.ToLower(family)] {
		ids = append(ids, entry.ID())
	}
	return ids
}

// Entry finds this very package file.
func (i *Index) Entry(id string) (IndexEntry, bool) {
	entry, _ := i.Resolve(id)
	return entry, strings.EqualFold(entry.ID(), id)
}

// Without returns the index without some package files. The ids are in lower case.
func (i *Index) Without(gone map[string]bool) *Index {
	rest := &Index{families: maps.Clone(i.families), size: i.size}
	for id := range gone {
		family, _ := splitVersion(id)
		kept := slices.DeleteFunc(slices.Clone(rest.families[family]), func(entry IndexEntry) bool { return strings.EqualFold(entry.ID(), id) })
		rest.size -= len(rest.families[family]) - len(kept)
		rest.families[family] = kept
	}
	return rest
}

// Holds reports whether the Hub knows this very package file.
func (i *Index) Holds(id string) bool {
	_, match := i.Resolve(id)
	_, version := splitVersion(id)
	_, err := strconv.Atoi(version)
	return match == Satisfied && err == nil
}

// Resolve finds the package file for a declared dependency such as
// "Creator.Name.3", "Creator.Name.min3" or "Creator.Name.latest". When the exact
// version is not on the Hub it returns the newest one with OtherVersion.
func (i *Index) Resolve(declared string) (IndexEntry, Match) {
	family, wanted := splitVersion(strings.TrimSpace(declared))
	newest, isKnown := i.Newest(family)
	if !isKnown {
		return IndexEntry{}, NotFound
	}
	if wanted == latestVersion {
		return newest, Satisfied
	}
	if minimum, isMinimum := strings.CutPrefix(wanted, minimumPrefix); isMinimum {
		if number, err := strconv.Atoi(minimum); err == nil && newest.Version >= number {
			return newest, Satisfied
		}
		return newest, OtherVersion
	}
	if number, err := strconv.Atoi(wanted); err == nil {
		for _, entry := range i.families[family] {
			if entry.Version == number {
				return entry, Satisfied
			}
		}
	}
	return newest, OtherVersion
}

// splitVersion separates "Creator.Name.3" into a lower-case family and version.
func splitVersion(id string) (family, version string) {
	id = strings.ToLower(id)
	separator := strings.LastIndex(id, ".")
	if separator < 0 {
		return id, ""
	}
	return id[:separator], id[separator+1:]
}
