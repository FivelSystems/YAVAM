package pictures

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"math/rand"
	"testing"
)

// noisy is a picture that does not compress, red on the left and blue on the right.
func noisy(width, height int) image.Image {
	random := rand.New(rand.NewSource(1))
	picture := image.NewRGBA(image.Rect(0, 0, width, height))
	for y := range height {
		for x := range width {
			shade := uint8(random.Intn(60))
			pixel := color.RGBA{R: 190 + shade, A: 255}
			if x >= width/2 {
				pixel = color.RGBA{B: 190 + shade, A: 255}
			}
			picture.Set(x, y, pixel)
		}
	}
	return picture
}

func asPNG(t *testing.T, picture image.Image) []byte {
	t.Helper()
	var out bytes.Buffer
	if err := png.Encode(&out, picture); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func TestALargePictureBecomesSmallerAndStaysTheSamePicture(t *testing.T) {
	large := asPNG(t, noisy(2600, 1300))
	small := Shrink(large)
	picture, format, err := image.Decode(bytes.NewReader(small))
	if err != nil || format != "jpeg" {
		t.Fatalf("%s, %v", format, err)
	}
	if size := picture.Bounds().Size(); size != image.Pt(1280, 640) || len(small)*4 > len(large) {
		t.Errorf("%v with %d of %d bytes", size, len(small), len(large))
	}
	left, _, leftBlue, _ := picture.At(300, 300).RGBA()
	right, _, rightBlue, _ := picture.At(1000, 300).RGBA()
	if left < 0xa000 || leftBlue > 0x4000 || right > 0x4000 || rightBlue < 0xa000 {
		t.Errorf("wrong colours: %x %x, %x %x", left, leftBlue, right, rightBlue)
	}
	if again := Shrink(small); !bytes.Equal(again, small) {
		t.Error("it should not change what it made")
	}
}

func TestAPNGThatFitsOnlyBecomesAJPEG(t *testing.T) {
	small := Shrink(asPNG(t, noisy(900, 700)))
	picture, err := jpeg.Decode(bytes.NewReader(small))
	if err != nil || picture.Bounds().Size() != image.Pt(900, 700) {
		t.Fatalf("%v", err)
	}
}

func TestOtherDataStaysAsItIs(t *testing.T) {
	var bomb bytes.Buffer
	bomb.Write(asPNG(t, image.NewGray(image.Rect(0, 0, 8000, 7000))))
	bomb.Write(make([]byte, smallEnoughBytes))
	for name, data := range map[string][]byte{
		"small":        asPNG(t, noisy(40, 40)),
		"no picture":   bytes.Repeat([]byte("x"), smallEnoughBytes+1),
		"cut off":      asPNG(t, noisy(1400, 700))[:smallEnoughBytes+1],
		"far too many": bomb.Bytes(),
		"empty":        {},
	} {
		if !bytes.Equal(Shrink(data), data) {
			t.Errorf("%s was changed", name)
		}
	}
}
