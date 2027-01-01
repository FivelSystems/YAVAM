package hub

import (
	"encoding/json"
	"fmt"
	"strconv"
)

// Query selects one page of the catalogue. Everything but Text takes one of the
// values the Hub knows; empty means no restriction.
type Query struct {
	// Text is looked for in titles, creators, tag lines and tags.
	Text     string
	Sort     string
	Category string
	Type     string
	Creator  string
	Tag      string
	Page     int
	PerPage  int
}

// Info is what the Hub says about itself.
type Info struct {
	LastUpdate Number `json:"last_update"`
}

// Page is one page of search results.
type Page struct {
	Pagination Pagination `json:"pagination"`
	Resources  []Resource `json:"resources"`
}

// Pagination describes the position of a Page in all results.
type Pagination struct {
	Page       Number `json:"page"`
	PerPage    Number `json:"perpage"`
	TotalFound Number `json:"total_found"`
	TotalPages Number `json:"total_pages"`
}

// Resource is one Hub listing, which can offer several package files.
type Resource struct {
	ID              Number `json:"resource_id"`
	Title           string `json:"title"`
	TagLine         string `json:"tag_line"`
	Creator         string `json:"username"`
	Type            string `json:"type"`
	Category        string `json:"category"`
	Tags            string `json:"tags"`
	Version         string `json:"version_string"`
	ImageURL        string `json:"image_url"`
	ExternalURL     string `json:"external_url"`
	Downloadable    Flag   `json:"hubDownloadable"`
	DownloadCount   Number `json:"download_count"`
	RatingAverage   Number `json:"rating_avg"`
	RatingCount     Number `json:"rating_count"`
	LastUpdate      Number `json:"last_update"`
	DependencyCount Number `json:"dependency_count"`
	Files           []File `json:"hubFiles"`
	// Dependencies is only filled by Client.Detail.
	Dependencies DependencyGroups `json:"dependencies"`
}

// File is one package file of a Resource.
type File struct {
	Name    string `json:"filename"`
	Size    Number `json:"file_size"`
	License string `json:"licenseType"`
	URL     string `json:"urlHosted"`
}

// Dependency is a package that a Resource needs, as its creator declared it.
type Dependency struct {
	ID  string `json:"filename"`
	URL string `json:"downloadUrl"`
}

// DependencyGroups holds the dependencies per package. The Hub sends an empty
// list instead of an object when there are none.
type DependencyGroups map[string][]Dependency

func (g *DependencyGroups) UnmarshalJSON(raw []byte) error {
	if len(raw) == 0 || raw[0] != '{' {
		*g = nil
		return nil
	}
	return json.Unmarshal(raw, (*map[string][]Dependency)(g))
}

// Number accepts the Hub's mix of JSON numbers, numeric strings, "" and null.
type Number float64

func (n *Number) UnmarshalJSON(raw []byte) error {
	text, err := scalarText(raw)
	if err != nil {
		return err
	}
	if text == "" || text == "null" {
		*n = 0
		return nil
	}
	value, err := strconv.ParseFloat(text, 64)
	if err != nil {
		return fmt.Errorf("hub number %q: %w", text, err)
	}
	*n = Number(value)
	return nil
}

// Flag accepts the Hub's booleans, which arrive as true, "true" or "1".
type Flag bool

func (f *Flag) UnmarshalJSON(raw []byte) error {
	text, err := scalarText(raw)
	if err != nil {
		return err
	}
	*f = text == "true" || text == "1"
	return nil
}

func scalarText(raw []byte) (string, error) {
	if len(raw) == 0 || raw[0] != '"' {
		return string(raw), nil
	}
	var text string
	err := json.Unmarshal(raw, &text)
	return text, err
}
