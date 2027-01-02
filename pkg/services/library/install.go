package library

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"yavam/pkg/services/jobs"
)

// replaceWithCopy copies source over target, which keeps its old content until the copy is complete.
func replaceWithCopy(source, target string) error {
	from, err := os.Open(source)
	if err != nil {
		return err
	}
	defer from.Close()
	return jobs.ReplaceWhole(target, func(file io.Writer) error {
		return jobs.CopyStream(context.Background(), file, from, func(int64) {})
	})
}

// notInstalled describes the files that were left out. For a single file the reason is enough.
func notInstalled(requested int, names, reasons []string) error {
	if len(reasons) == 0 {
		return nil
	}
	if requested == 1 {
		return errors.New(reasons[0])
	}
	described := make([]string, len(names))
	for i, name := range names {
		described[i] = fmt.Sprintf("%s (%s)", name, reasons[i])
	}
	return fmt.Errorf("the following files were ignored or skipped: %s", strings.Join(described, ", "))
}

// Install copies a list of files to the target library folder
func (s *defaultLibraryService) Install(files []string, targetLib string, overwrite bool, onProgress func(current, total int, filename string)) ([]string, error) {
	var installed []string
	var ignored, reasons []string
	ignore := func(name, reason string) {
		ignored = append(ignored, name)
		reasons = append(reasons, reason)
	}

	// 1. Pre-calculate total size for Disk Space Check
	var totalSize uint64
	for _, f := range files {
		info, err := os.Stat(f)
		if err == nil {
			totalSize += uint64(info.Size())
		}
	}

	// 2. Check Disk Space
	spaceInfo, err := s.system.GetDiskSpace(targetLib)
	if err == nil {
		if spaceInfo.Free < totalSize {
			return nil, fmt.Errorf("insufficient disk space: need %d bytes, have %d bytes available", totalSize, spaceInfo.Free)
		}
	}

	// Install directly to the repository root
	destDir := targetLib
	totalFiles := len(files)

	for i, f := range files {
		func() {
			fileName := filepath.Base(f)
			// Emit Progress at the END of processing this file
			defer func() {
				if onProgress != nil {
					onProgress(i+1, totalFiles, fileName)
				}
			}()

			lowerName := strings.ToLower(fileName)
			if !strings.HasSuffix(lowerName, ".var") && !strings.HasSuffix(lowerName, ".var.disabled") {
				ignore(fileName, "not a package")
				return // continue loop
			}

			destPath := filepath.Join(destDir, fileName)

			// Check for collision if overwrite is false
			if !overwrite {
				if info, err := os.Stat(destPath); err == nil && !info.IsDir() {
					// Collision found, check if it's the exact same file first to avoid false alarm
					if srcInfo, err := os.Stat(f); err == nil {
						if os.SameFile(srcInfo, info) {
							return // continue
						}
					}
					// Skip
					ignore(fileName, "already in this library")
					return // continue
				}
			} else {
				// Self-overwrite prevention
				if pkgInfo, err := os.Stat(f); err == nil {
					if destInfo, err := os.Stat(destPath); err == nil {
						if os.SameFile(pkgInfo, destInfo) {
							return // continue
						}
					}
				}
			}

			if err := replaceWithCopy(f, destPath); err != nil {
				ignore(fileName, err.Error())
				return
			}

			installed = append(installed, destPath)
		}()
	}

	return installed, notInstalled(len(files), ignored, reasons)
}

// CheckCollisions checks if files already exist in the destination library without copying
func (s *defaultLibraryService) CheckCollisions(filePaths []string, destLibPath string) ([]string, error) {
	var collisions []string
	for _, src := range filePaths {
		baseName := filepath.Base(src)
		dest := filepath.Join(destLibPath, baseName)
		if info, err := os.Stat(dest); err == nil && !info.IsDir() {
			collisions = append(collisions, baseName)
		}
	}
	return collisions, nil
}
