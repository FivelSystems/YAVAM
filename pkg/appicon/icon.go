// Package appicon builds the app's icon from rendered images and shows it on the window.
package appicon

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"fmt"
	"image/png"
	"sort"
)

const (
	maxImages         = 8
	maxSidePixels     = 256
	maxEncodedBytes   = 512 * 1024
	icoHeaderBytes    = 6
	icoEntryBytes     = 16
	icoTypeIcon       = 1
	icoColourPlanes   = 1
	icoBitsPerPixel   = 32
	icoDimensionLimit = 256 // The format writes this size as 0.
)

type iconImage struct {
	side int
	png  []byte
}

// Icon is one picture in several sizes, smallest first.
type Icon struct {
	images []iconImage
}

// Parse reads base64-encoded square PNG images, one per size.
func Parse(encodedImages []string) (*Icon, error) {
	if len(encodedImages) == 0 || len(encodedImages) > maxImages {
		return nil, fmt.Errorf("an icon needs 1 to %d images, got %d", maxImages, len(encodedImages))
	}
	icon := &Icon{}
	for _, encoded := range encodedImages {
		if len(encoded) > maxEncodedBytes {
			return nil, errors.New("icon image is too large")
		}
		data, err := base64.StdEncoding.DecodeString(encoded)
		if err != nil {
			return nil, fmt.Errorf("icon image is not base64: %w", err)
		}
		size, err := png.DecodeConfig(bytes.NewReader(data))
		if err != nil {
			return nil, fmt.Errorf("icon image is not a PNG: %w", err)
		}
		if size.Width != size.Height || size.Width > maxSidePixels {
			return nil, fmt.Errorf("icon image must be square and at most %d pixels, got %dx%d", maxSidePixels, size.Width, size.Height)
		}
		if _, err := png.Decode(bytes.NewReader(data)); err != nil {
			return nil, fmt.Errorf("icon image is damaged: %w", err)
		}
		icon.images = append(icon.images, iconImage{side: size.Width, png: data})
	}
	sort.Slice(icon.images, func(i, j int) bool { return icon.images[i].side < icon.images[j].side })
	return icon, nil
}

// ICO encodes the icon as the contents of a Windows .ico file.
func (i *Icon) ICO() []byte {
	var file bytes.Buffer
	write := func(values ...uint16) {
		for _, value := range values {
			_ = binary.Write(&file, binary.LittleEndian, value)
		}
	}
	write(0, icoTypeIcon, uint16(len(i.images)))
	offset := icoHeaderBytes + icoEntryBytes*len(i.images)
	for _, image := range i.images {
		side := byte(image.side % icoDimensionLimit)
		file.Write([]byte{side, side, 0, 0})
		write(icoColourPlanes, icoBitsPerPixel)
		_ = binary.Write(&file, binary.LittleEndian, [2]uint32{uint32(len(image.png)), uint32(offset)})
		offset += len(image.png)
	}
	for _, image := range i.images {
		file.Write(image.png)
	}
	return file.Bytes()
}

// closestTo returns the smallest image that is at least `side` pixels, or the largest one.
func (i *Icon) closestTo(side int) iconImage {
	for _, image := range i.images {
		if image.side >= side {
			return image
		}
	}
	return i.images[len(i.images)-1]
}
