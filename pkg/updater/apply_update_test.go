package updater

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const (
	installedContent = "installed version"
	updateContent    = "new version"
	updatePath       = "/yavam.exe"
)

func trustTestKey(t *testing.T) ed25519.PrivateKey {
	t.Helper()
	public, private, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	original := PublicKey
	t.Cleanup(func() { PublicKey = original })
	PublicKey = base64.StdEncoding.EncodeToString(public)
	return private
}

func sign(key ed25519.PrivateKey, content string) string {
	digest := sha256.Sum256([]byte(content))
	return base64.StdEncoding.EncodeToString(ed25519.Sign(key, digest[:]))
}

func serve(content string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(content)) }
}

// installFrom applies an update served by the handlers to a temporary executable
// and returns that executable's path.
func installFrom(t *testing.T, executable, signature http.HandlerFunc) (string, error) {
	t.Helper()
	exePath := filepath.Join(t.TempDir(), "yavam.exe")
	if err := os.WriteFile(exePath, []byte(installedContent), 0755); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc(updatePath, executable)
	mux.HandleFunc(updatePath+signatureSuffix, signature)
	ts := httptest.NewServer(mux)
	defer ts.Close()
	return exePath, applyUpdateTo(ts.URL+updatePath, exePath)
}

func assertContent(t *testing.T, path, want string) {
	t.Helper()
	if content, err := os.ReadFile(path); err != nil || string(content) != want {
		t.Errorf("%s contains %q (%v), want %q", filepath.Base(path), content, err, want)
	}
}

func assertMissing(t *testing.T, path string) {
	t.Helper()
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Errorf("%s was left behind", filepath.Base(path))
	}
}

func TestApplyUpdateInstallsSignedRelease(t *testing.T) {
	key := trustTestKey(t)
	exePath, err := installFrom(t, serve(updateContent), serve(sign(key, updateContent)+"\n"))
	if err != nil {
		t.Fatalf("applyUpdateTo: %v", err)
	}
	assertContent(t, exePath, updateContent)
	assertContent(t, exePath+".old", installedContent)
	assertMissing(t, exePath+".new")
}

func TestApplyUpdateRejectsUntrustedOrBrokenDownloads(t *testing.T) {
	key := trustTestKey(t)
	_, otherKey, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	valid := serve(sign(key, updateContent))
	cutShort := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Length", "1000")
		w.Write([]byte("partial"))
	}

	cases := map[string]struct{ executable, signature http.HandlerFunc }{
		"tampered executable":       {serve(updateContent + " with malware"), valid},
		"signed with another key":   {serve(updateContent), serve(sign(otherKey, updateContent))},
		"signature of another file": {serve(updateContent), serve(sign(key, "other release"))},
		"missing signature":         {serve(updateContent), http.NotFound},
		"empty signature":           {serve(updateContent), serve("")},
		"unreadable signature":      {serve(updateContent), serve("<html>not a signature</html>")},
		"oversized signature":       {serve(updateContent), serve(strings.Repeat("A", maxSignatureBytes+1))},
		"executable is error page":  {http.NotFound, valid},
		"executable is empty":       {serve(""), valid},
		"executable is cut short":   {cutShort, valid},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			exePath, err := installFrom(t, c.executable, c.signature)
			if err == nil {
				t.Error("the update was accepted")
			}
			assertContent(t, exePath, installedContent)
			assertMissing(t, exePath+".new")
			assertMissing(t, exePath+".old")
		})
	}
}

// The embedded key must keep matching the key that signs releases, or installed
// copies could no longer update. The values come from the published v1.3.24.
func TestEmbeddedKeyMatchesPublishedRelease(t *testing.T) {
	const (
		publishedDigest    = "99da9d9a4a8b2a982abb49085b1b041bd50ac1529ea849a47b64243b1664e0fb"
		publishedSignature = "2HPOsr20PxBaN3xdNS/ZEVX3n5dymhFgRHJL7idglN59l4W4sZ+we6UQIfdlRymihUVWqJhuRZDU/4gbcf+ZCw=="
	)
	digest, err := hex.DecodeString(publishedDigest)
	if err != nil {
		t.Fatal(err)
	}
	if err := verifyDigest([sha256.Size]byte(digest), publishedSignature); err != nil {
		t.Errorf("published release rejected: %v", err)
	}
}
