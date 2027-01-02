package library

import (
	"errors"
	"fmt"
	"io/fs"
	"os"

	"yavam/pkg/database"
	"yavam/pkg/models"
	"yavam/pkg/parser"
	"yavam/pkg/scanner"
	"yavam/pkg/utils"
)

// Reindex reads the named files again and stores what it finds. A file that is
// gone is forgotten, unless its enabled or disabled twin took its place.
func (s *defaultLibraryService) Reindex(libraryPath string, paths []string) error {
	if s.db == nil || len(paths) == 0 {
		return nil
	}
	libraryID, found, err := s.db.LibraryID(libraryPath)
	if err != nil {
		return err
	}
	if !found {
		return database.ErrLibraryNotFound
	}

	var present []models.VarPackage
	read := make(map[string]bool, len(paths))
	for _, path := range paths {
		relPath := canonicalRelPath(path, libraryPath)
		if read[relPath] {
			continue
		}
		read[relPath] = true

		file, err := statPackageOrTwin(path)
		if errors.Is(err, fs.ErrNotExist) {
			if err := s.db.DeletePackage(libraryID, relPath); err != nil {
				return err
			}
			continue
		}
		if err != nil {
			return fmt.Errorf("read changed package: %w", err)
		}
		file.Meta = identify(file.Meta, file.FilePath)
		present = append(present, readPackage(file, s.thumbCache, parser.ParseVarMetadataWithOptions))
	}

	rows := make([]database.PackageRow, 0, len(present))
	for _, file := range present {
		rows = append(rows, packageToRow(file, libraryID, libraryPath))
	}
	if err := s.db.UpsertPackages(rows); err != nil {
		return err
	}
	return persistDependencies(s.db, present)
}

func statPackageOrTwin(path string) (models.VarPackage, error) {
	info, err := os.Stat(path)
	if errors.Is(err, fs.ErrNotExist) {
		if twin := utils.ToggledPackagePath(path); twin != "" {
			if twinInfo, twinErr := os.Stat(twin); twinErr == nil {
				return scanner.DescribeFile(twin, twinInfo), nil
			}
		}
	}
	if err != nil {
		return models.VarPackage{}, err
	}
	return scanner.DescribeFile(path, info), nil
}
