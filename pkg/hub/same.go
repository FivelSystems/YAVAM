package hub

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
)

// maxProofBytes bounds what is loaded to compare two packages.
const maxProofBytes = 32 << 20

// ErrNotSame is returned when the Hub hands out a different file under the same name.
var ErrNotSame = errors.New("the file on the Hub is not the same")

// ConfirmSame proves that a local package can be downloaded again right now. It asks
// the Hub anew instead of trusting what is remembered, and loads the end of the file
// from where a download would come from. That part lists everything in the package
// with its checksum, so the whole file need not be loaded. The Hub's own record of a
// size is not proof: it can be outdated.
func (c *Catalogue) ConfirmSame(ctx context.Context, id string, local io.ReaderAt, size int64) (FoundPackage, error) {
	if !IsID(id) {
		return FoundPackage{}, fmt.Errorf("%s: %w", id, ErrNotOffered)
	}
	answer, err := c.client.FindPackages(ctx, []string{id})
	if err != nil {
		return FoundPackage{}, err
	}
	c.remember([]string{id}, answer)
	found := answer[strings.ToLower(id)]
	if !found.IsOffered() {
		return FoundPackage{}, fmt.Errorf("%s: %w", id, ErrNotOffered)
	}
	return found, c.downloader.confirmSame(ctx, found.File, local, size)
}

func (d *downloader) confirmSame(ctx context.Context, file File, local io.ReaderAt, size int64) error {
	start, err := directoryStart(local, size)
	if err != nil {
		return fmt.Errorf("%s: %w: the local file cannot be read: %w", file.Name, ErrNotSame, err)
	}
	if size-start > maxProofBytes {
		return fmt.Errorf("%s: %w: its list of contents is too long to compare", file.Name, ErrNotSame)
	}
	own := make([]byte, size-start)
	if _, err := local.ReadAt(own, start); err != nil && err != io.EOF {
		return err
	}

	ctx, cancel := context.WithTimeout(ctx, stallLimit)
	defer cancel()
	response, err := d.request(ctx, file, fmt.Sprintf("bytes=%d-%d", start, size-1))
	if err != nil {
		return err
	}
	defer response.Body.Close()
	// The answer names the full size, and a shorter file has no such part at all.
	isSameSize := response.StatusCode == http.StatusPartialContent && response.Header.Get("Content-Range") == fmt.Sprintf("bytes %d-%d/%d", start, size-1, size)
	if !isSameSize {
		return fmt.Errorf("%s: %w", file.Name, ErrNotSame)
	}
	theirs, err := io.ReadAll(io.LimitReader(response.Body, int64(len(own))+1))
	if err != nil {
		return fmt.Errorf("%w: %w", ErrUnreachable, err)
	}
	if !bytes.Equal(own, theirs) {
		return fmt.Errorf("%s: %w", file.Name, ErrNotSame)
	}
	return nil
}

// directoryStart is where the contents of an archive end and its list of them begins.
func directoryStart(archive io.ReaderAt, size int64) (int64, error) {
	reader, err := zip.NewReader(archive, size)
	if err != nil {
		return 0, err
	}
	var end int64
	for _, entry := range reader.File {
		offset, err := entry.DataOffset()
		if err != nil {
			return 0, err
		}
		end = max(end, offset+int64(entry.CompressedSize64))
	}
	if end >= size {
		return 0, zip.ErrFormat
	}
	return end, nil
}
