// Package hubtest is a Hub for tests that never leaves the computer.
package hubtest

import (
	"context"
	"encoding/json"
	"io"
	"os"
	"strings"

	"yavam/pkg/hub"
)

// Hub offers the files of its resources. With IsDown set it does not answer.
type Hub struct {
	Resources []hub.Resource
	// Content is what every download delivers, unless Failure is set.
	Content []byte
	Failure error
	IsDown  bool
	// IsChanged makes every download a different file than the one it is compared with.
	IsChanged bool
	// TakenDown are packages that the full list still names.
	TakenDown []string
	// Listed are further packages that only the full list names, with their page.
	Listed map[string]int
	// Asked are the ids and names that were sent to the Hub.
	Asked []string
}

// File is a package file the Hub hands out.
func File(id string, size int) hub.File {
	return hub.File{Name: id + ".var", Size: hub.Number(size), License: "CC BY", URL: "https://hub.virtamate.com/resources/1/download?file=1"}
}

func (h *Hub) Search(_ context.Context, query hub.Query) (hub.Page, error) {
	if h.IsDown {
		return hub.Page{}, hub.ErrUnreachable
	}
	h.Asked = append(h.Asked, query.Text)
	return hub.Page{Resources: h.Resources, Pagination: hub.Pagination{TotalFound: hub.Number(len(h.Resources))}}, nil
}

func (h *Hub) Resource(_ context.Context, id int) (hub.Resource, error) {
	if h.IsDown {
		return hub.Resource{}, hub.ErrUnreachable
	}
	for _, resource := range h.Resources {
		if int(resource.ID) == id {
			return resource, nil
		}
	}
	return hub.Resource{}, hub.ErrNotListed
}

func (h *Hub) Files(_ context.Context, ids []string) (map[string]hub.FoundPackage, error) {
	if h.IsDown && len(ids) > 0 {
		return nil, hub.ErrUnreachable
	}
	h.Asked = append(h.Asked, ids...)
	return h.KnownFiles(ids), nil
}

func (h *Hub) KnownFiles(ids []string) map[string]hub.FoundPackage {
	found := make(map[string]hub.FoundPackage)
	for _, resource := range h.Resources {
		for _, file := range resource.Files {
			for _, id := range ids {
				if strings.EqualFold(file.ID(), id) {
					found[strings.ToLower(id)] = hub.FoundPackage{File: file, ResourceID: int(resource.ID)}
				}
			}
		}
	}
	return found
}

func (h *Hub) Index(context.Context) (*hub.Index, error) {
	if h.IsDown {
		return nil, hub.ErrUnreachable
	}
	files := make(map[string]int)
	for _, resource := range h.Resources {
		for _, file := range resource.Files {
			files[file.Name] = int(resource.ID)
		}
	}
	for _, id := range h.TakenDown {
		files[id+".var"] = 999
	}
	for id, page := range h.Listed {
		files[id+".var"] = page
	}
	content, err := json.Marshal(files)
	if err != nil {
		return nil, err
	}
	return hub.ParseIndex(content)
}

func (h *Hub) Download(_ context.Context, _ string, part *os.File, progress func(received int64)) error {
	if h.Failure != nil {
		return h.Failure
	}
	written, err := part.Write(h.Content)
	progress(int64(written))
	return err
}

func (h *Hub) ConfirmSame(ctx context.Context, id string, _ io.ReaderAt, _ int64) (hub.FoundPackage, error) {
	files, err := h.Files(ctx, []string{id})
	if err != nil {
		return hub.FoundPackage{}, err
	}
	found := files[strings.ToLower(id)]
	switch {
	case !found.IsOffered():
		return hub.FoundPackage{}, hub.ErrNotOffered
	case h.IsChanged:
		return hub.FoundPackage{}, hub.ErrNotSame
	}
	return found, nil
}

func (h *Hub) TryAgain() {}
