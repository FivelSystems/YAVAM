package hub

import (
	"archive/zip"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

const (
	hubHost         = "hub.virtamate.com"
	consentCookie   = "vamhubconsent"
	maxDownloadHops = 5
	maxPackageBytes = 8 << 30
	// stallLimit ends a download that receives nothing, however long it may take
	// as a whole.
	stallLimit = time.Minute
)

// downloadHosts are the only places a package or picture may come from. A leading
// dot accepts any subdomain.
var downloadHosts = []string{hubHost, ".virtamate.com", ".cdn77.org"}

var (
	// ErrNotOffered is returned when the Hub does not hand out a file (any more).
	ErrNotOffered = errors.New("the Hub does not offer this file")
	// ErrDamaged is returned when what arrived is not a complete package.
	ErrDamaged = errors.New("the downloaded file is not a complete package")
)

type downloader struct {
	client   *http.Client
	checkURL func(address *url.URL) error
}

func newDownloader() *downloader {
	return &downloader{client: &http.Client{}, checkURL: checkDownloadURL}
}

// Download writes a package file to part, after asking the Hub where it is now,
// and checks that it arrived complete.
func (c *Catalogue) Download(ctx context.Context, id string, part *os.File, progress func(received int64)) error {
	if !IsID(id) {
		return fmt.Errorf("%s: %w", id, ErrNotOffered)
	}
	found, err := c.client.FindPackages(ctx, []string{id})
	if err != nil {
		return err
	}
	file := found[strings.ToLower(id)]
	if !file.IsOffered() {
		return fmt.Errorf("%s: %w", id, ErrNotOffered)
	}
	return c.downloader.fetch(ctx, file.File, part, progress)
}

func (d *downloader) fetch(ctx context.Context, file File, part *os.File, progress func(received int64)) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	stall := time.AfterFunc(stallLimit, cancel)
	defer stall.Stop()

	response, err := d.request(ctx, file, "")
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("%w: HTTP status %d", ErrUnreachable, response.StatusCode)
	}

	source := &watchedReader{source: response.Body, stall: stall, progress: progress}
	written, err := io.Copy(part, io.LimitReader(source, maxPackageBytes+1))
	if source.err != nil {
		return fmt.Errorf("%w: %w", ErrUnreachable, source.err)
	}
	if err != nil {
		return err
	}
	// The Hub's own record of a size can be outdated, so the download server's wins.
	expected := response.ContentLength
	if expected < 0 {
		expected = int64(file.Size)
	}
	if expected > 0 && written != expected {
		return fmt.Errorf("%w: received %d of %d bytes", ErrDamaged, written, expected)
	}
	return checkIsPackage(part, written)
}

// request asks for a file, or for a part of it. The caller closes the body, and
// judges any status that does not say that the file is gone or the server is down.
func (d *downloader) request(ctx context.Context, file File, byteRange string) (*http.Response, error) {
	address, err := url.Parse(file.URL)
	if err != nil {
		return nil, fmt.Errorf("%w: unreadable address", ErrNotOffered)
	}
	if err := d.checkURL(address); err != nil {
		return nil, err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address.String(), nil)
	if err != nil {
		return nil, fmt.Errorf("create download request: %w", err)
	}
	request.Header.Set("User-Agent", genericUserAgent)
	request.AddCookie(&http.Cookie{Name: consentCookie, Value: "yes"})
	if byteRange != "" {
		request.Header.Set("Range", byteRange)
	}

	client := *d.client
	client.CheckRedirect = func(next *http.Request, previous []*http.Request) error {
		if len(previous) >= maxDownloadHops {
			return errors.New("too many redirects")
		}
		return d.checkURL(next.URL)
	}
	response, err := client.Do(request)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrUnreachable, err)
	}
	switch status := response.StatusCode; {
	case status == http.StatusNotFound || status == http.StatusForbidden || status == http.StatusGone:
		response.Body.Close()
		return nil, fmt.Errorf("%s: %w", file.Name, ErrNotOffered)
	case status >= http.StatusInternalServerError || status == http.StatusTooManyRequests:
		response.Body.Close()
		return nil, fmt.Errorf("%w: HTTP status %d", ErrUnreachable, status)
	}
	return response, nil
}

// watchedReader reports progress, and keeps what went wrong with the connection
// apart from what goes wrong with the disk.
type watchedReader struct {
	source   io.Reader
	stall    *time.Timer
	progress func(received int64)
	received int64
	err      error
}

func (w *watchedReader) Read(buffer []byte) (int, error) {
	read, err := w.source.Read(buffer)
	if read > 0 {
		w.stall.Reset(stallLimit)
		w.received += int64(read)
		w.progress(w.received)
	}
	if err != nil && err != io.EOF {
		w.err = err
	}
	return read, err
}

// checkIsPackage also catches a web page sent in place of the file.
func checkIsPackage(content io.ReaderAt, size int64) error {
	archive, err := zip.NewReader(content, size)
	if err != nil {
		return ErrDamaged
	}
	for _, entry := range archive.File {
		if strings.EqualFold(entry.Name, "meta.json") {
			return nil
		}
	}
	return ErrDamaged
}

func checkDownloadURL(address *url.URL) error {
	host := strings.ToLower(address.Hostname())
	if address.Scheme == "https" && address.Port() == "" && address.User == nil {
		for _, allowed := range downloadHosts {
			if host == allowed || (strings.HasPrefix(allowed, ".") && strings.HasSuffix(host, allowed)) {
				return nil
			}
		}
	}
	return fmt.Errorf("%w: refused an address at %s://%s", ErrNotOffered, address.Scheme, host)
}
