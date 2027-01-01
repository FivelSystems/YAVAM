package appicon

import (
	"bytes"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"unsafe"
)

func encodedImage(t *testing.T, width, height int) string {
	t.Helper()
	var file bytes.Buffer
	if err := png.Encode(&file, image.NewRGBA(image.Rect(0, 0, width, height))); err != nil {
		t.Fatal(err)
	}
	return base64.StdEncoding.EncodeToString(file.Bytes())
}

func TestParseRefusesAnythingButSmallSquarePNGs(t *testing.T) {
	valid := encodedImage(t, 32, 32)
	cases := map[string][]string{
		"no images":   nil,
		"too many":    {valid, valid, valid, valid, valid, valid, valid, valid, valid},
		"not base64":  {"***"},
		"not a PNG":   {base64.StdEncoding.EncodeToString([]byte("hello"))},
		"cut short":   {valid[:len(valid)/8*4]},
		"not square":  {encodedImage(t, 32, 16)},
		"too big":     {encodedImage(t, 512, 512)},
		"too heavy":   {strings.Repeat("A", maxEncodedBytes+1)},
		"one bad one": {valid, "***"},
	}
	for name, images := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := Parse(images); err == nil {
				t.Error("expected an error")
			}
		})
	}
}

func TestClosestTo(t *testing.T) {
	icon, err := Parse([]string{encodedImage(t, 256, 256), encodedImage(t, 16, 16), encodedImage(t, 48, 48)})
	if err != nil {
		t.Fatal(err)
	}
	for wanted, expected := range map[int]int{16: 16, 20: 48, 48: 48, 64: 256, 300: 256} {
		if got := icon.closestTo(wanted).side; got != expected {
			t.Errorf("closestTo(%d) = %d, want %d", wanted, got, expected)
		}
	}
}

// The tray library hands the file to LoadImage, so Windows itself has to accept it.
func TestWindowsLoadsTheIcon(t *testing.T) {
	icon, err := Parse([]string{encodedImage(t, 16, 16), encodedImage(t, 32, 32), encodedImage(t, 256, 256)})
	if err != nil {
		t.Fatal(err)
	}
	contents := icon.ICO()
	if count := binary.LittleEndian.Uint16(contents[4:]); count != 3 {
		t.Fatalf("file lists %d images, want 3", count)
	}
	path := filepath.Join(t.TempDir(), "icon.ico")
	if err := os.WriteFile(path, contents, 0o600); err != nil {
		t.Fatal(err)
	}
	name, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		t.Fatal(err)
	}
	const imageIcon, loadFromFile, defaultSize = 1, 0x10, 0x40
	handle, _, loadErr := user32.NewProc("LoadImageW").Call(0, uintptr(unsafe.Pointer(name)), imageIcon, 0, 0, loadFromFile|defaultSize)
	if handle == 0 {
		t.Fatalf("LoadImage refused the file: %v", loadErr)
	}
	destroy([]uintptr{handle})

	handle, err = createHandle(icon.closestTo(32), 32)
	if err != nil {
		t.Fatal(err)
	}
	destroy([]uintptr{handle})
}

func TestShowWithoutAWindow(t *testing.T) {
	icon, err := Parse([]string{encodedImage(t, 32, 32)})
	if err != nil {
		t.Fatal(err)
	}
	if err := new(Window).Show(icon); !errors.Is(err, ErrNoWindow) {
		t.Errorf("got %v, want ErrNoWindow", err)
	}
}
