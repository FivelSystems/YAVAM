package ownfiles

import (
	"os"
	"path/filepath"
	"slices"
	"strings"

	"yavam/pkg/database"
	"yavam/pkg/utils"
)

// place is a folder whose Custom and Saves are read.
type place struct {
	path string
	// isLoose is set if no library belongs to it, so its files can use any copy.
	isLoose bool
}

// Folder is what the user can decide about one place, and how far it was read.
type Folder struct {
	Path    string `json:"path"`
	IsLoose bool   `json:"isLoose"`
	// State is off for a game whose files the user does not want to be read.
	State State `json:"state"`
	// IsReachable is false for an unplugged drive. What was read last stays valid.
	IsReachable bool `json:"isReachable"`
	// Files counts those that use packages.
	Files       int      `json:"files"`
	Unread      []Unread `json:"unread"`
	UnreadCount int      `json:"unreadCount"`
	// Libraries are the ones that belong to this game.
	Libraries []string `json:"libraries"`
}

// placesOf returns the games of the libraries, unless the user turned them off, and
// the folders the user added.
func placesOf(libraries []string, choices []database.OwnFileChoice) []place {
	isRead := make(map[string]bool, len(choices))
	for _, choice := range choices {
		isRead[utils.CanonPath(choice.Path)] = choice.IsRead
	}
	var places []place
	isOfLibrary := make(map[string]bool)
	for _, game := range gamesOf(libraries) {
		key := utils.CanonPath(game)
		isOfLibrary[key] = true
		if wanted, isDecided := isRead[key]; wanted || !isDecided {
			places = append(places, place{path: game})
		}
	}
	for _, choice := range choices {
		if choice.IsRead && !isOfLibrary[utils.CanonPath(choice.Path)] {
			places = append(places, place{path: choice.Path, isLoose: true})
		}
	}
	return places
}

// Beside returns the game folder next to a library if it has files that can be read.
func Beside(library string) string {
	game := GameOf(library)
	if game == "" {
		return ""
	}
	for _, name := range contentFolders {
		if info, err := os.Stat(filepath.Join(game, name)); err == nil && info.IsDir() {
			return game
		}
	}
	return ""
}

// NamesOf gives each folder the shortest name that tells it from the others.
func NamesOf(folders []string) map[string]string {
	holders := make(map[string]int)
	for _, folder := range folders {
		holders[strings.ToLower(filepath.Base(folder))]++
	}
	names := make(map[string]string, len(folders))
	for _, folder := range folders {
		names[folder] = filepath.Base(folder)
		if parent := filepath.Base(filepath.Dir(folder)); holders[strings.ToLower(filepath.Base(folder))] > 1 && parent != string(filepath.Separator) {
			names[folder] = parent + " / " + filepath.Base(folder)
		}
	}
	return names
}

// Folders lists every place the user can decide about.
func (s *Service) Folders(libraries []string) ([]Folder, error) {
	choices, err := s.store.OwnFileChoices()
	if err != nil {
		return nil, err
	}
	s.Snapshot(libraries)
	s.mu.Lock()
	read, isCurrent := s.folders, s.knownFor == keyOf(libraries, placesOf(libraries, choices))
	s.mu.Unlock()

	folders := []Folder{}
	add := func(folder Folder) {
		at := slices.IndexFunc(read, func(other Folder) bool { return utils.CanonPath(other.Path) == utils.CanonPath(folder.Path) })
		if folder.State != Off && at >= 0 && isCurrent {
			isLoose, owners := folder.IsLoose, folder.Libraries
			folder = read[at]
			folder.IsLoose, folder.Libraries = isLoose, owners
		}
		folders = append(folders, folder)
	}
	places := placesOf(libraries, choices)
	for _, game := range gamesOf(libraries) {
		folder := Folder{Path: game, State: Off, IsReachable: true, Unread: []Unread{}, Libraries: []string{}}
		if slices.ContainsFunc(places, func(p place) bool { return p.path == game }) {
			folder.State = Reading
		}
		for _, library := range libraries {
			if utils.CanonPath(GameOf(library)) == utils.CanonPath(game) {
				folder.Libraries = append(folder.Libraries, library)
			}
		}
		add(folder)
	}
	for _, place := range places {
		if place.isLoose {
			add(Folder{Path: place.path, IsLoose: true, State: Reading, IsReachable: true, Unread: []Unread{}, Libraries: []string{}})
		}
	}
	return folders, nil
}
