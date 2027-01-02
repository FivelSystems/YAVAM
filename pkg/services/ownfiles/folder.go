package ownfiles

import (
	"context"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"yavam/pkg/database"
	"yavam/pkg/utils"
)

const packagesFolder = "addonpackages"

var (
	contentFolders = []string{"Custom", "Saves"}
	// contentSuffixes are the text files in which the game names packages.
	contentSuffixes = []string{".json", ".vap", ".vaj"}
)

// GameOf returns the game folder a library belongs to, or "" for any other folder.
// The game loads packages only from AddonPackages and the folders inside it.
func GameOf(libraryPath string) string {
	for folder := filepath.Clean(libraryPath); ; {
		parent := filepath.Dir(folder)
		if parent == folder {
			return ""
		}
		if strings.EqualFold(filepath.Base(folder), packagesFolder) {
			return parent
		}
		folder = parent
	}
}

// IsLoadedBy reports whether a game loads the package at path.
func IsLoadedBy(path, game string) bool {
	return utils.IsInsideFolder(path, filepath.Join(game, packagesFolder))
}

func gamesOf(libraries []string) []string {
	var games []string
	for _, library := range libraries {
		game := GameOf(library)
		isSame := func(other string) bool { return utils.CanonPath(other) == utils.CanonPath(game) }
		if game != "" && !slices.ContainsFunc(games, isSame) {
			games = append(games, game)
		}
	}
	return games
}

// Describe puts the path of an own file, relative to its game, into words.
func Describe(relPath string) (name, kind, folder string) {
	path := filepath.ToSlash(relPath)
	at := strings.LastIndex(path, "/")
	folder, name = path[:max(at, 0)], path[at+1:]
	name = strings.TrimSuffix(name, filepath.Ext(name))
	inFolder := strings.ToLower(folder) + "/"
	for _, place := range kindsByFolder {
		if strings.HasPrefix(inFolder, place.prefix) {
			return strings.TrimPrefix(name, "Preset_"), place.kind, folder
		}
	}
	return name, "file", folder
}

var kindsByFolder = []struct{ prefix, kind string }{
	{"saves/scene/", "scene"},
	{"saves/person/appearance/", "look"},
	{"saves/person/full/", "look"},
	{"saves/person/pose/", "pose"},
	{"custom/atom/person/appearance/", "look"},
	{"custom/atom/person/pose/", "pose"},
	{"custom/atom/person/clothing/", "clothing"},
	{"custom/atom/person/hair/", "hair"},
	{"custom/atom/person/skin/", "skin"},
	{"custom/clothing/", "clothing"},
	{"custom/hair/", "hair"},
}

// folderReader goes through the content folders of one game. It opens files for
// reading only and never writes anything there.
type folderReader struct {
	ctx     context.Context
	game    string
	known   map[string]database.OwnFile // by lower-cased relative path
	visited map[string]bool             // real paths of linked folders

	present map[string]bool
	changed []database.OwnFile

	unread      []Unread
	unreadCount int
}

func (r *folderReader) read() error {
	for _, name := range contentFolders {
		folder := filepath.Join(r.game, name)
		if _, err := os.Stat(folder); os.IsNotExist(err) {
			if _, err := os.Lstat(folder); err == nil {
				r.skip(name, true, err) // a link that leads nowhere right now
			}
			continue
		}
		r.visitLinked(folder, name)
		if err := r.ctx.Err(); err != nil {
			return err
		}
	}
	return nil
}

// visitLinked follows a folder that may be a link, unless it was there already.
func (r *folderReader) visitLinked(folder, relative string) {
	real, err := filepath.EvalSymlinks(folder)
	if err != nil {
		r.skip(relative, true, err)
		return
	}
	if real = utils.CanonPath(real); r.visited[real] {
		return
	}
	r.visited[real] = true
	r.visit(folder, relative)
}

func (r *folderReader) visit(folder, relative string) {
	entries, err := os.ReadDir(folder)
	if err != nil {
		r.skip(relative, true, err)
	}
	for _, entry := range entries {
		if r.ctx.Err() != nil {
			return
		}
		path, relPath := filepath.Join(folder, entry.Name()), filepath.Join(relative, entry.Name())
		switch {
		case entry.IsDir():
			r.visit(path, relPath)
		case entry.Type()&(fs.ModeSymlink|fs.ModeIrregular) != 0:
			info, err := os.Stat(path)
			switch {
			case err != nil:
				r.skip(relPath, !isContent(path), err)
			case info.IsDir():
				r.visitLinked(path, relPath)
			default:
				r.visitFile(path, relPath, info)
			}
		default:
			if !isContent(entry.Name()) {
				continue
			}
			info, err := entry.Info()
			if err != nil {
				r.skip(relPath, false, err)
				continue
			}
			r.visitFile(path, relPath, info)
		}
	}
}

func isContent(name string) bool {
	return slices.Contains(contentSuffixes, strings.ToLower(filepath.Ext(name)))
}

func (r *folderReader) visitFile(path, relPath string, info fs.FileInfo) {
	if !isContent(path) {
		return
	}
	key := strings.ToLower(relPath)
	file := database.OwnFile{RelPath: relPath, Size: info.Size(), ModifiedAt: info.ModTime().UnixNano()}
	if before, isKnown := r.known[key]; isKnown && before.Size == file.Size && before.ModifiedAt == file.ModifiedAt {
		r.present[key] = true
		return
	}
	content, err := os.Open(path)
	if err != nil {
		r.skip(relPath, false, err)
		return
	}
	defer content.Close()
	if file.Uses, err = findReferences(content); err != nil {
		r.skip(relPath, false, err)
		return
	}
	r.present[key] = true
	r.changed = append(r.changed, file)
}

// skip notes something that could not be read. What was known about it stays.
func (r *folderReader) skip(relPath string, isFolder bool, err error) {
	if r.unreadCount++; r.unreadCount <= unreadNamed {
		r.unread = append(r.unread, describeUnread(relPath, isFolder, err))
	}
	key := strings.ToLower(relPath)
	for known := range r.known {
		if known == key || strings.HasPrefix(known, key+string(filepath.Separator)) {
			r.present[known] = true
		}
	}
}

func (r *folderReader) gone() []string {
	var gone []string
	for key, file := range r.known {
		if !r.present[key] {
			gone = append(gone, file.RelPath)
		}
	}
	return gone
}
