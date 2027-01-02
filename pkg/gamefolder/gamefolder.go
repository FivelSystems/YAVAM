// Package gamefolder tells what a folder is to the game, so that only folders the
// game can load packages from, or that have nothing to do with it, become libraries.
// It looks at what is inside a folder, never at its own name, and writes nothing.
package gamefolder

import (
	"errors"
	"os"
	"path/filepath"
	"strings"

	"yavam/pkg/utils"
)

const (
	// PackagesFolder is the only folder the game loads packages from.
	PackagesFolder = "AddonPackages"

	executable   = "VaM.exe"
	customFolder = "Custom"
	savesFolder  = "Saves"
)

// Kind is what a folder is to the game.
type Kind string

const (
	// Fine is any folder that nothing speaks against.
	Fine Kind = "fine"
	// Game is the folder the game is installed in.
	Game Kind = "game"
	// Content is, or lies in, the folders of a game that hold the user's own files.
	Content Kind = "content"
	// Above is a folder around a game.
	Above Kind = "above"
	// Scenes holds own files like a game does, but there is no game.
	Scenes Kind = "scenes"
	// WindowsDrive is the whole drive Windows is on.
	WindowsDrive Kind = "windows"
	// Drive is any other whole drive.
	Drive Kind = "drive"
)

// Check is the answer about one folder.
type Check struct {
	Kind Kind `json:"kind"`
	// IsRefused is set for folders that cannot be a library.
	IsRefused bool `json:"isRefused"`
	// Message says why, or what to know about a folder that is accepted.
	Message string `json:"message"`
	// Suggestion is the folder that was probably meant, if there is one.
	Suggestion string `json:"suggestion"`
}

var refusals = map[Kind]string{
	Game:         "This is the whole game folder, and VaM would not load packages added here.",
	Content:      "These are your own files, not packages.",
	Above:        "There is a whole game inside this folder.",
	WindowsDrive: "This is the whole drive Windows is on.",
}

var notes = map[Kind]string{
	Scenes: "This looks like your own files, not packages. You can still use it if there are .var files in it.",
	Drive:  "This is a whole drive. YAVAM will look for packages in all its folders.",
}

// Look says whether the folder at path can be a library. A folder that is reached
// through a link is judged by both places.
func Look(path string) Check {
	path = filepath.Clean(strings.TrimSpace(path))
	if !filepath.IsAbs(path) {
		return Check{Kind: Fine}
	}
	check := look(path)
	if check.IsRefused {
		return check
	}
	if place := behindLink(path); place != "" && !strings.EqualFold(place, path) {
		if behind := look(place); behind.IsRefused {
			return behind
		}
	}
	return check
}

// behindLink returns where path leads. EvalSymlinks does not follow junctions.
func behindLink(path string) string {
	if target, err := os.Readlink(path); err == nil && filepath.IsAbs(target) {
		return filepath.Clean(target)
	}
	real, err := filepath.EvalSymlinks(path)
	if err != nil {
		return ""
	}
	return real
}

// Refusal is the reason the folder cannot be a library, or nil.
func Refusal(path string) error {
	if check := Look(path); check.IsRefused {
		return errors.New(check.Message)
	}
	return nil
}

func look(path string) Check {
	if isGame(path) {
		return refuse(Game, packagesOf(path))
	}
	if game, place := gameAround(path); game != "" {
		switch {
		case strings.EqualFold(place, PackagesFolder):
			return Check{Kind: Fine}
		case strings.EqualFold(place, customFolder), strings.EqualFold(place, savesFolder):
			return refuse(Content, packagesOf(game))
		}
	}
	if games := gamesIn(path); len(games) > 0 {
		suggestion := ""
		if len(games) == 1 {
			suggestion = packagesOf(games[0])
		}
		return refuse(Above, suggestion)
	}
	switch {
	case isWholeDrive(path) && strings.EqualFold(filepath.VolumeName(path), windowsDrive()):
		return refuse(WindowsDrive, "")
	case isWholeDrive(path):
		return Check{Kind: Drive, Message: notes[Drive]}
	case isFolder(filepath.Join(path, customFolder)) && isFolder(filepath.Join(path, savesFolder)):
		return Check{Kind: Scenes, Message: notes[Scenes]}
	}
	return Check{Kind: Fine}
}

// Around is the answer for a folder in which these AddonPackages folders were found,
// at any depth. Those that do not belong to a game do not count.
func Around(packageFolders []string) Check {
	var found []string
	for _, folder := range packageFolders {
		if isGame(filepath.Dir(folder)) {
			found = append(found, folder)
		}
	}
	switch len(found) {
	case 0:
		return Check{Kind: Fine}
	case 1:
		return refuse(Above, found[0])
	}
	return refuse(Above, "")
}

func refuse(kind Kind, suggestion string) Check {
	advice := " Choose a folder with .var files."
	if suggestion != "" {
		advice = " Choose a folder with .var files, such as the game’s AddonPackages."
	}
	return Check{Kind: kind, IsRefused: true, Message: refusals[kind] + advice, Suggestion: suggestion}
}

func isGame(folder string) bool {
	if info, err := os.Stat(filepath.Join(folder, executable)); err == nil && info.Mode().IsRegular() {
		return true
	}
	return isFolder(filepath.Join(folder, PackagesFolder)) && isFolder(filepath.Join(folder, customFolder)) && isFolder(filepath.Join(folder, savesFolder))
}

// gameAround returns the nearest game that path lies in, and the name of the game's
// own folder on the way there.
func gameAround(path string) (game, place string) {
	for folder := path; ; {
		parent := filepath.Dir(folder)
		if parent == folder {
			return "", ""
		}
		if isGame(parent) {
			return parent, filepath.Base(folder)
		}
		folder = parent
	}
}

func gamesIn(path string) []string {
	entries, err := os.ReadDir(path)
	if err != nil {
		return nil
	}
	var games []string
	for _, entry := range entries {
		// A linked folder does not count as a directory here, but can be one.
		isMaybeFolder := entry.IsDir() || entry.Type()&(os.ModeSymlink|os.ModeIrregular) != 0
		if folder := filepath.Join(path, entry.Name()); isMaybeFolder && isGame(folder) {
			games = append(games, folder)
		}
	}
	return games
}

// HoldsOwnFiles reports whether path lies in the folders of the game that hold the
// user's own files.
func HoldsOwnFiles(path, game string) bool {
	return utils.IsInsideFolder(path, filepath.Join(game, customFolder)) || utils.IsInsideFolder(path, filepath.Join(game, savesFolder))
}

func packagesOf(game string) string {
	if folder := filepath.Join(game, PackagesFolder); isFolder(folder) {
		return folder
	}
	return ""
}

func isFolder(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.IsDir()
}

// isWholeDrive is true for "D:\", but not for the top of a network share.
func isWholeDrive(path string) bool {
	volume := filepath.VolumeName(path)
	return len(volume) == len("C:") && len(path) == len(volume)+1
}
