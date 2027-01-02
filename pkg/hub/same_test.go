package hub

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"
)

func packageHolding(t *testing.T, scene string) []byte {
	t.Helper()
	var buffer bytes.Buffer
	archive := zip.NewWriter(&buffer)
	for name, content := range map[string]string{"meta.json": "{}", "scene.json": scene} {
		entry, err := archive.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Store})
		if err != nil {
			t.Fatal(err)
		}
		fmt.Fprint(entry, content)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	return buffer.Bytes()
}

func TestOnlyAProvenDownloadCounts(t *testing.T) {
	// Entries are written in random order, so both files are made from the same bytes.
	own := packageHolding(t, "one")
	edited := bytes.Replace(own, []byte("one"), []byte("two"), 1)
	edited[len(edited)-60] ^= 1
	serveFile := func(content []byte) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(content))
		}
	}
	serveStatus := func(status int) http.HandlerFunc {
		return func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(status) }
	}
	for name, test := range map[string]struct {
		file   http.HandlerFunc
		answer string
		want   error
	}{
		"the same":                     {serveFile(own), "", nil},
		"edited, of the same size":     {serveFile(edited), "", ErrNotSame},
		"longer than the record says":  {serveFile(append(bytes.Clone(own), 0)), "", ErrNotSame},
		"shorter than the record says": {serveFile(own[:20]), "", ErrNotSame},
		"a web page instead":           {serveStatus(http.StatusOK), "", ErrNotSame},
		"listed, but the file is gone": {serveStatus(http.StatusNotFound), "", ErrNotOffered},
		"the server is down":           {serveStatus(http.StatusServiceUnavailable), "", ErrUnreachable},
		"taken down":                   {serveFile(own), `{"packages":{}}`, ErrNotOffered},
		"only on another site":         {serveFile(own), `{"packages":{"A.Look.1":{"filename":"A.Look.1.var","file_size":"9","resource_id":"1","downloadUrl":"null"}}}`, ErrNotOffered},
	} {
		t.Run(name, func(t *testing.T) {
			files := httptest.NewServer(test.file)
			defer files.Close()
			answer := test.answer
			if answer == "" {
				answer = fmt.Sprintf(`{"packages":{"A.Look.1":{"filename":"A.Look.1.var","file_size":"%d","resource_id":"1","downloadUrl":"%s/file"}}}`, len(own), files.URL)
			}
			api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { fmt.Fprint(w, answer) }))
			defer api.Close()
			catalogue := newCatalogue(newClient(api.URL, api.Client()), &downloader{client: files.Client(), checkURL: func(*url.URL) error { return nil }})
			// What was remembered must not count.
			catalogue.remember([]string{"A.Look.1"}, map[string]FoundPackage{"a.look.1": {File: File{Name: "A.Look.1.var", URL: files.URL}, ResourceID: 1}})

			if _, err := catalogue.ConfirmSame(context.Background(), "A.Look.1", bytes.NewReader(own), int64(len(own))); !errors.Is(err, test.want) {
				t.Fatalf("err = %v, want %v", err, test.want)
			}
		})
	}
}
