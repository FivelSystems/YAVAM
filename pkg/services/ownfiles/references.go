package ownfiles

import (
	"bytes"
	"errors"
	"io"
	"slices"
	"strings"
)

const (
	readChunk = 256 << 10
	// maxReference is longer than any file name Windows allows.
	maxReference = 260
)

// pathMark separates the package from the path inside it: "Creator.Package.3:/Custom/...".
var pathMark = []byte(":/")

// notInNames are characters that no package name holds, so one of them comes before it.
const notInNames = "\"\\/:*?<>|\r\n\t"

// findReferences returns the packages a content file names, lower-cased and sorted.
// The text is not parsed, so damaged files and any size are fine.
func findReferences(content io.Reader) ([]string, error) {
	found := make(map[string]bool)
	buffer, kept := make([]byte, maxReference+readChunk), 0
	isStart := true
	for {
		count, err := io.ReadFull(content, buffer[kept:])
		text := buffer[:kept+count]
		collectReferences(text, isStart, found)
		if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		// A reference can lie across two chunks.
		kept = copy(buffer, text[len(text)-maxReference:])
		isStart = false
	}
	references := make([]string, 0, len(found))
	for reference := range found {
		references = append(references, reference)
	}
	slices.Sort(references)
	return references, nil
}

func collectReferences(text []byte, isStart bool, found map[string]bool) {
	for offset := 0; ; {
		at := bytes.Index(text[offset:], pathMark)
		if at < 0 {
			return
		}
		end := offset + at
		offset = end + len(pathMark)
		start := bytes.LastIndexAny(text[:end], notInNames)
		if start < 0 && !isStart {
			continue // cut off; the previous chunk held all of it
		}
		name := strings.ToLower(string(text[start+1 : end]))
		if len(name) > maxReference {
			continue
		}
		// Plugins save lists in one value. A name may hold these characters as well,
		// so both readings are kept: one that matches nothing does no harm.
		for _, candidate := range []string{name, name[strings.LastIndexAny(name, ",;=")+1:]} {
			if candidate = strings.TrimSpace(candidate); isReference(candidate) {
				found[candidate] = true
			}
		}
	}
}

// isReference reports whether a text reads "creator.package.version".
func isReference(text string) bool {
	dot := strings.LastIndex(text, ".")
	if dot < 0 || strings.IndexByte(text[:dot], '.') <= 0 || strings.HasSuffix(text[:dot], ".") {
		return false
	}
	version := text[dot+1:]
	if version == "latest" {
		return true
	}
	number := strings.TrimPrefix(version, "min")
	return number != "" && strings.Trim(number, "0123456789") == ""
}
