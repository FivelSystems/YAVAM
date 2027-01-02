package hub

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"
)

func clientAnswering(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	return newClient(server.URL, server.Client())
}

func TestSearchSendsQueryAndReadsMixedTypes(t *testing.T) {
	var sent map[string]string
	client := clientAnswering(t, func(w http.ResponseWriter, r *http.Request) {
		if err := json.NewDecoder(r.Body).Decode(&sent); err != nil {
			t.Errorf("request body: %v", err)
		}
		if agent := r.UserAgent(); agent != genericUserAgent {
			t.Errorf("the request names the application: %q", agent)
		}
		io.WriteString(w, `{"status":"success",
			"pagination":{"page":"2","perpage":"24","total_found":49051,"total_pages":2044},
			"resources":[{"resource_id":"7","title":"Example","rating_avg":null,"download_count":"12",
				"hubDownloadable":"true","dependency_count":3,
				"hubFiles":[{"filename":"Creator.Example.1.var","file_size":"3974881"}]}]}`)
	})

	page, err := client.Search(context.Background(), Query{Text: "example", Type: "Looks", Page: 2, PerPage: 24})
	if err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string]string{
		"source": "VaM", "action": "getResources", "search": "example", "type": "Looks", "page": "2", "perpage": "24",
	} {
		if sent[name] != want {
			t.Errorf("sent %s = %q, want %q", name, sent[name], want)
		}
	}
	if _, present := sent["username"]; present {
		t.Error("an unused filter was sent")
	}
	if page.Pagination.TotalFound != 49051 || len(page.Resources) != 1 {
		t.Fatalf("unexpected page: %+v", page)
	}
	resource := page.Resources[0]
	if resource.ID != 7 || resource.RatingAverage != 0 || resource.DownloadCount != 12 || !resource.Downloadable || resource.Files[0].Size != 3974881 {
		t.Errorf("unexpected resource: %+v", resource)
	}
}

func TestBadAnswersCountAsUnreachable(t *testing.T) {
	for name, handler := range map[string]http.HandlerFunc{
		"error with HTTP 200": func(w http.ResponseWriter, _ *http.Request) {
			io.WriteString(w, `{"status":"error","error":"Invalid action"}`)
		},
		"redirect":   func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, "/elsewhere", http.StatusFound) },
		"too large":  func(w http.ResponseWriter, _ *http.Request) { w.Write(make([]byte, maxResponseBytes+1)) },
		"web page":   func(w http.ResponseWriter, _ *http.Request) { io.WriteString(w, "<html></html>") },
		"overloaded": func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusServiceUnavailable) },
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := clientAnswering(t, handler).Info(context.Background()); !errors.Is(err, ErrUnreachable) {
				t.Fatalf("err = %v", err)
			}
		})
	}
}

// fakeHub answers lookups for the packages it has and counts the requests.
func fakeHub(t *testing.T, packages map[string]int, asked *[]string) *Catalogue {
	t.Helper()
	client := clientAnswering(t, func(w http.ResponseWriter, r *http.Request) {
		var request map[string]string
		if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
			t.Error(err)
		}
		*asked = append(*asked, request["action"]+":"+request["packages"]+request["resource_id"])
		if request["action"] == "getResourceDetail" {
			io.WriteString(w, `{"status":"error","error":"Resource not found."}`)
			return
		}
		answers := []string{}
		for _, id := range strings.Split(request["packages"], ",") {
			if resource, isKnown := packages[id]; isKnown {
				answers = append(answers, fmt.Sprintf(`%q:{"filename":"%s.var","file_size":"1","resource_id":"%d","downloadUrl":"https://hub.virtamate.com/resources/1/download?file=2"}`, id, id, resource))
			} else {
				answers = append(answers, fmt.Sprintf(`%q:{"filename":"null","resource_id":"null","downloadUrl":"null"}`, id))
			}
		}
		fmt.Fprintf(w, `{"packages":{%s}}`, strings.Join(answers, ","))
	})
	return newCatalogue(client, newDownloader())
}

func TestLookupsAreBatchedAndRemembered(t *testing.T) {
	var asked []string
	packages, ids := map[string]int{}, []string{"Nobody.Nothing.1", "With,Comma.Name.1"}
	for i := range 60 {
		id := fmt.Sprintf("Creator.Name%d.1", i)
		packages[id] = i + 1
		ids = append(ids, id)
	}
	catalogue := fakeHub(t, packages, &asked)
	if known := catalogue.KnownFiles(ids); len(known) != 0 || len(asked) != 0 {
		t.Fatalf("known = %d, asked %d times", len(known), len(asked))
	}
	for range 2 {
		found, err := catalogue.Files(context.Background(), ids)
		if err != nil || len(found) != 60 {
			t.Fatalf("found %d, err %v", len(found), err)
		}
	}
	if len(asked) != 2 || slices.ContainsFunc(asked, func(request string) bool { return strings.Contains(request, "Comma") }) {
		t.Errorf("asked %d times: %v", len(asked), asked)
	}
	for range 2 {
		if _, err := catalogue.Resource(context.Background(), 5); !errors.Is(err, ErrNotListed) {
			t.Errorf("err = %v", err)
		}
	}
	if len(asked) != 3 {
		t.Errorf("a removed page was asked for again: %v", asked[2:])
	}
}

func TestIndexResolvesDependencyForms(t *testing.T) {
	index, err := ParseIndex([]byte(`{"Creator.Hair.2.var":10,"Creator.Hair.11.var":11,"Other.Skin.5.var":"12","Broken.Name.x.var":13,"../Escape.1.var":14}`))
	if err != nil {
		t.Fatal(err)
	}
	if index.Len() != 3 {
		t.Errorf("Len = %d", index.Len())
	}
	for declared, want := range map[string]struct {
		file  string
		match Match
	}{
		"Creator.Hair.latest": {"Creator.Hair.11.var", Satisfied},
		"creator.hair.2":      {"Creator.Hair.2.var", Satisfied},
		"Creator.Hair.min3":   {"Creator.Hair.11.var", Satisfied},
		"Creator.Hair.min12":  {"Creator.Hair.11.var", OtherVersion},
		"Creator.Hair.7":      {"Creator.Hair.11.var", OtherVersion},
		"Nobody.Nothing.1":    {"", NotFound},
	} {
		entry, match := index.Resolve(declared)
		if entry.FileName != want.file || match != want.match {
			t.Errorf("Resolve(%q) = %q, %v; want %q, %v", declared, entry.FileName, match, want.file, want.match)
		}
	}
	if !index.Holds("Creator.Hair.2") || index.Holds("Creator.Hair.3") || index.Holds("Creator.Hair.latest") {
		t.Error("Holds must be about the exact file")
	}
}

func packageBytes(t *testing.T) []byte {
	t.Helper()
	var buffer bytes.Buffer
	archive := zip.NewWriter(&buffer)
	if _, err := archive.Create("meta.json"); err != nil {
		t.Fatal(err)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	return buffer.Bytes()
}

func TestDownloadAcceptsOnlyCompletePackages(t *testing.T) {
	valid := packageBytes(t)
	for name, test := range map[string]struct {
		content             []byte
		status              int
		announced, recorded int
		want                error
	}{
		"complete":                       {valid, 200, len(valid), len(valid), nil},
		"outdated record":                {valid, 200, len(valid), len(valid) + 1, nil},
		"cut off":                        {valid, 200, len(valid) + 1, len(valid), ErrUnreachable},
		"cut off, only the record knows": {valid, 200, 0, len(valid) + 1, ErrDamaged},
		"web page":                       {[]byte("<html></html>"), 200, 0, 0, ErrDamaged},
		"removed":                        {nil, 404, 0, 0, ErrNotOffered},
		"down":                           {nil, 503, 0, 0, ErrUnreachable},
	} {
		t.Run(name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if _, err := r.Cookie(consentCookie); err != nil {
					t.Error("the consent cookie was not sent")
				}
				if test.announced > 0 {
					w.Header().Set("Content-Length", strconv.Itoa(test.announced))
				}
				w.WriteHeader(test.status)
				if test.announced == 0 {
					w.(http.Flusher).Flush()
				}
				w.Write(test.content)
			}))
			defer server.Close()
			part, err := os.Create(filepath.Join(t.TempDir(), "part"))
			if err != nil {
				t.Fatal(err)
			}
			defer part.Close()
			loader := &downloader{client: server.Client(), checkURL: func(*url.URL) error { return nil }}
			err = loader.fetch(context.Background(), File{Name: "Creator.Example.1.var", Size: Number(test.recorded), URL: server.URL}, part, func(int64) {})
			if !errors.Is(err, test.want) {
				t.Fatalf("err = %v, want %v", err, test.want)
			}
		})
	}
}

func TestOnlyHubAddressesAreLoaded(t *testing.T) {
	for address, allowed := range map[string]bool{
		"https://hub.virtamate.com/resources/1/download?file=2": true,
		"https://1424104733.rsc.cdn77.org/data":                 true,
		"http://hub.virtamate.com/":                             false,
		"https://127.0.0.1/":                                    false,
		"https://evilvirtamate.com/":                            false,
		"https://hub.virtamate.com:8443/":                       false,
		"https://user@hub.virtamate.com/":                       false,
	} {
		parsed, err := url.Parse(address)
		if err != nil {
			t.Fatal(err)
		}
		if (checkDownloadURL(parsed) == nil) != allowed {
			t.Errorf("%s: allowed = %v, want %v", address, !allowed, allowed)
		}
		if picture := (Resource{ImageURL: address}).Picture(); (picture != "") != allowed {
			t.Errorf("picture at %s: %q", address, picture)
		}
	}
}

func TestDeclaredPrefersTheGroupOfTheFile(t *testing.T) {
	resource := Resource{Dependencies: DependencyGroups{"A.One": {{ID: "B.Skin.1"}, {ID: "b.skin.1"}}, "A.Two": {{ID: "C.Hat.2"}}}}
	if got := resource.Declared("a.one"); !slices.Equal(got, []string{"B.Skin.1"}) {
		t.Errorf("own group: %v", got)
	}
	if got := resource.Declared("A.Other"); len(got) != 2 {
		t.Errorf("unknown group: %v", got)
	}
}

// TestLiveHub checks that the real Hub still matches the documented surface. It
// runs only when YAVAM_HUB_LIVE is set, so ordinary test runs stay offline.
func TestLiveHub(t *testing.T) {
	if os.Getenv("YAVAM_HUB_LIVE") == "" {
		t.Skip("set YAVAM_HUB_LIVE=1 to contact the real Hub")
	}
	const smallFreePlugin = 6513
	ctx, catalogue := context.Background(), NewCatalogue()
	index, err := catalogue.Index(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for name, sort := range Sorts {
		page, err := catalogue.Search(ctx, Query{Sort: sort, Type: HubTypes([]string{"plugin"}), PerPage: 5})
		if err != nil || len(page.Resources) == 0 {
			t.Errorf("sort %s: %d resources, %v", name, len(page.Resources), err)
		}
	}
	resource, err := catalogue.Resource(ctx, smallFreePlugin)
	if err != nil || len(resource.Files) == 0 {
		t.Fatalf("%d files, %v", len(resource.Files), err)
	}
	part, err := os.Create(filepath.Join(t.TempDir(), "part"))
	if err != nil {
		t.Fatal(err)
	}
	defer part.Close()
	var received int64
	if err := catalogue.Download(ctx, resource.Files[0].ID(), part, func(bytes int64) { received = bytes }); err != nil {
		t.Fatal(err)
	}
	answer, err := http.Head(PictureURL(smallFreePlugin))
	if err != nil || answer.StatusCode != http.StatusOK {
		t.Errorf("picture: %v, %v", answer, err)
	}
	t.Logf("%d files in the index, %d bytes downloaded, picture %s", index.Len(), received, resource.ImageURL)
}

func TestSeveralCategoriesAreOneListWithoutSpaces(t *testing.T) {
	if got := HubTypes([]string{"Look", "hair", "Textures"}); got != "Looks,Hairstyles,Textures" {
		t.Errorf("got %q", got)
	}
	if got := HubTypes(nil); got != "" {
		t.Errorf("no category became %q", got)
	}
}
