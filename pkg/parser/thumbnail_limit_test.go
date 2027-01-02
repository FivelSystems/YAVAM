package parser

import (
	"archive/zip"
	"os"
	"path/filepath"
	"testing"
)

func TestAPictureIsReadCompletelyOrNotAtAll(t *testing.T) {
	for name, size := range map[string]int{"large": maxThumbnailBytes, "too large": maxThumbnailBytes + 1} {
		path := filepath.Join(t.TempDir(), "A.B.1.var")
		file, err := os.Create(path)
		if err != nil {
			t.Fatal(err)
		}
		archive := zip.NewWriter(file)
		meta, _ := archive.Create("meta.json")
		meta.Write([]byte(`{"creatorName":"A","packageName":"B"}`))
		picture, _ := archive.Create("package.jpg")
		picture.Write(make([]byte, size))
		if err := archive.Close(); err != nil {
			t.Fatal(err)
		}
		file.Close()

		_, thumbnail, _, err := ParseVarMetadataWithOptions(path, ParseOptions{ExtractThumbnail: true})
		if err != nil {
			t.Fatal(err)
		}
		if isRead := len(thumbnail) == size; isRead != (size <= maxThumbnailBytes) || (!isRead && len(thumbnail) != 0) {
			t.Errorf("%s: got %d of %d bytes", name, len(thumbnail), size)
		}
	}
}
