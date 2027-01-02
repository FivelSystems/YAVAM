// Package hub finds and downloads packages from the public Virt-A-Mate Hub.
// The HTTP surface is unofficial and documented in docs/design/vam-hub-api.md.
package hub

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"yavam/pkg/utils"
)

const (
	notFoundMessage  = "Resource not found."
	defaultEndpoint  = "https://hub.virtamate.com/citizenx/api.php"
	requestTimeout   = 30 * time.Second
	maxResponseBytes = 16 << 20
	maxPerPage       = 100
	maxPerLookup     = 50
	// maxParallelRequests keeps YAVAM a polite guest, whatever asks for something.
	maxParallelRequests = 4
	// genericUserAgent keeps requests from identifying the application or its user.
	genericUserAgent = "Mozilla/5.0"
)

var (
	// ErrUnreachable is returned when the Hub gives no usable answer.
	ErrUnreachable = errors.New("the VaM Hub is not answering")
	// ErrNotListed is returned when the Hub has no page for a resource.
	ErrNotListed = errors.New("no longer listed on the Hub")
)

// Client talks to the Hub. Create it with NewClient.
type Client struct {
	endpoint   string
	httpClient *http.Client
	slots      chan struct{}
}

// NewClient returns a client for the public Hub.
func NewClient() *Client {
	return newClient(defaultEndpoint, &http.Client{Timeout: requestTimeout})
}

// newClient refuses redirects: the API never sends them, and following one could
// lead the backend to an address inside the local network.
func newClient(endpoint string, httpClient *http.Client) *Client {
	httpClient.CheckRedirect = func(*http.Request, []*http.Request) error {
		return errors.New("hub redirected an API request")
	}
	return &Client{endpoint: endpoint, httpClient: httpClient, slots: make(chan struct{}, maxParallelRequests)}
}

// Info returns when the Hub last changed.
func (c *Client) Info(ctx context.Context) (Info, error) {
	var info Info
	err := c.call(ctx, "getInfo", nil, &info)
	return info, err
}

// Search returns one page of resources matching the query.
func (c *Client) Search(ctx context.Context, query Query) (Page, error) {
	var page Page
	err := c.call(ctx, "getResources", query.fields(), &page)
	return page, err
}

// Detail returns one resource by its Hub id.
func (c *Client) Detail(ctx context.Context, resourceID int) (Resource, error) {
	var resource Resource
	err := c.call(ctx, "getResourceDetail", map[string]string{
		"latest_image": "Y",
		"resource_id":  strconv.Itoa(resourceID),
	}, &resource)
	return resource, err
}

// FoundPackage is a package file located by name.
type FoundPackage struct {
	File
	ResourceID int
}

// ID is the file name without its suffix, such as "Creator.Name.3".
func (f File) ID() string { return strings.TrimSuffix(f.Name, packageSuffix) }

// IsOffered reports whether the Hub itself hands out the file.
func (f File) IsOffered() bool {
	return isAddress(f.URL) && !strings.HasSuffix(f.URL, "?file=")
}

// FindPackages locates packages by their exact ids, such as "Creator.Name.3".
// This sends the names to the Hub. The answer holds the known ones by lower-case id.
func (c *Client) FindPackages(ctx context.Context, ids []string) (map[string]FoundPackage, error) {
	var response struct {
		Packages map[string]struct {
			Name       string `json:"filename"`
			Size       Number `json:"file_size"`
			License    string `json:"licenseType"`
			URL        string `json:"downloadUrl"`
			ResourceID Number `json:"resource_id"`
		} `json:"packages"`
	}
	if err := c.call(ctx, "findPackages", map[string]string{"packages": strings.Join(ids, ",")}, &response); err != nil {
		return nil, err
	}
	found := make(map[string]FoundPackage, len(response.Packages))
	for asked, file := range response.Packages {
		if !strings.EqualFold(file.Name, asked+packageSuffix) || file.ResourceID == 0 {
			continue
		}
		found[strings.ToLower(asked)] = FoundPackage{File{file.Name, file.Size, file.License, file.URL}, int(file.ResourceID)}
	}
	return found, nil
}

// IsID reports whether a text can be looked up as a package. The Hub separates
// several of them with commas.
func IsID(id string) bool {
	return !strings.Contains(id, ",") && strings.Count(id, ".") >= 2 && utils.ValidateUploadFileName(id+packageSuffix) == nil
}

func (c *Client) call(ctx context.Context, action string, fields map[string]string, result any) error {
	payload := map[string]string{"source": "VaM", "action": action}
	for name, value := range fields {
		payload[name] = value
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("encode hub request %s: %w", action, err)
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("create hub request %s: %w", action, err)
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Accept", "application/json")

	content, err := c.read(request, maxResponseBytes)
	if err != nil {
		return fmt.Errorf("hub request %s: %w", action, err)
	}
	return decode(action, content, result)
}

// read waits for its turn, sends a request and returns the whole answer.
func (c *Client) read(request *http.Request, limit int64) ([]byte, error) {
	select {
	case c.slots <- struct{}{}:
		defer func() { <-c.slots }()
	case <-request.Context().Done():
		return nil, request.Context().Err()
	}
	request.Header.Set("User-Agent", genericUserAgent)
	response, err := c.httpClient.Do(request)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrUnreachable, err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("%w: HTTP status %d", ErrUnreachable, response.StatusCode)
	}
	content, err := io.ReadAll(io.LimitReader(response.Body, limit+1))
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrUnreachable, err)
	}
	if int64(len(content)) > limit {
		return nil, fmt.Errorf("%w: the answer is too large", ErrUnreachable)
	}
	return content, nil
}

// decode checks for an error first because the Hub reports errors with HTTP 200.
// Successful details carry no status at all.
func decode(action string, content []byte, result any) error {
	var envelope struct {
		Status string `json:"status"`
		Error  string `json:"error"`
	}
	if err := json.Unmarshal(content, &envelope); err != nil {
		return fmt.Errorf("%w: unreadable answer to %s: %w", ErrUnreachable, action, err)
	}
	if envelope.Error == notFoundMessage {
		return ErrNotListed
	}
	if envelope.Error != "" || (envelope.Status != "" && envelope.Status != "success") {
		return fmt.Errorf("%w: %s was rejected: %q", ErrUnreachable, action, envelope.Error)
	}
	if err := json.Unmarshal(content, result); err != nil {
		return fmt.Errorf("%w: unreadable answer to %s: %w", ErrUnreachable, action, err)
	}
	return nil
}

func (q Query) fields() map[string]string {
	fields := map[string]string{
		"latest_image": "Y",
		"page":         strconv.Itoa(max(q.Page, 1)),
		"perpage":      strconv.Itoa(min(max(q.PerPage, 1), maxPerPage)),
		"searchall":    strconv.FormatBool(q.Text != ""),
	}
	optional := map[string]string{
		"search":   q.Text,
		"sort":     q.Sort,
		"category": q.Category,
		"type":     q.Type,
		"username": q.Creator,
		"tags":     q.Tag,
	}
	for name, value := range optional {
		if value != "" {
			fields[name] = value
		}
	}
	return fields
}

// isAddress rejects the Hub's placeholders for a missing address.
func isAddress(value string) bool { return value != "" && value != "null" }
