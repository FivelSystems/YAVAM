// Package pictures makes pictures small enough to be sent to another device.
package pictures

import (
	"bytes"
	"image"
	"image/draw"
	"image/jpeg"
	_ "image/png" // lets image.Decode read PNG files
)

const (
	smallEnoughBytes = 300 << 10
	longestSide      = 1280
	// A small file can unfold to a picture that fills the memory.
	mostPixels  = 50_000_000
	jpegQuality = 85
)

// Each decoded picture takes up to 200 MB, so only a few are worked on at a time.
var workers = make(chan struct{}, 2)

// Shrink returns a large picture as a JPEG that is at most 1280 pixels wide and high.
// Anything else, and what it cannot read, comes back as it is. What it made once it
// does not change again.
func Shrink(data []byte) []byte {
	if len(data) <= smallEnoughBytes {
		return data
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || config.Width <= 0 || config.Height <= 0 || config.Width > mostPixels/config.Height {
		return data
	}
	if format == "jpeg" && max(config.Width, config.Height) <= longestSide {
		return data
	}

	workers <- struct{}{}
	defer func() { <-workers }()
	picture, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return data
	}
	var out bytes.Buffer
	if err := jpeg.Encode(&out, fit(picture), &jpeg.Options{Quality: jpegQuality}); err != nil || out.Len() >= len(data) {
		return data
	}
	return out.Bytes()
}

// fit averages the pixels that fall together, which keeps fine detail calm.
func fit(picture image.Image) *image.RGBA {
	bounds := picture.Bounds()
	source := image.NewRGBA(image.Rect(0, 0, bounds.Dx(), bounds.Dy()))
	draw.Draw(source, source.Bounds(), picture, bounds.Min, draw.Src)
	longest := max(bounds.Dx(), bounds.Dy())
	if longest <= longestSide {
		return source
	}

	width, height := max(1, bounds.Dx()*longestSide/longest), max(1, bounds.Dy()*longestSide/longest)
	target := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := range height {
		top, bottom := y*bounds.Dy()/height, (y+1)*bounds.Dy()/height
		for x := range width {
			left, right := x*bounds.Dx()/width, (x+1)*bounds.Dx()/width
			var sum [4]int
			for sourceY := top; sourceY < bottom; sourceY++ {
				row := source.Pix[sourceY*source.Stride+left*4 : sourceY*source.Stride+right*4]
				for i, value := range row {
					sum[i%4] += int(value)
				}
			}
			count := (bottom - top) * (right - left)
			at := target.PixOffset(x, y)
			for channel := range sum {
				target.Pix[at+channel] = uint8(sum[channel] / count)
			}
		}
	}
	return target
}
