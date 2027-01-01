package scanner

import (
	"os"
	"path/filepath"
	"strings"
	"yavam/pkg/models"
	"yavam/pkg/utils"
)

// Scanner handles file system operations
type Scanner struct{}

// Options say which part of a library folder is read.
type Options struct {
	// TopLevelOnly leaves out every subfolder.
	TopLevelOnly bool
}

// windowsSystemFolders sit in the root of every drive. They hold no packages of
// the user, except deleted ones in the recycle bin.
var windowsSystemFolders = map[string]bool{
	"$recycle.bin":              true,
	"system volume information": true,
}

func NewScanner() *Scanner {
	return &Scanner{}
}

// ScanForPackages walks the given directory and returns a list of potential package files.
// It looks for .var and .var.disabled files. complete is false when a folder or
// file could not be read, so packages may be missing from the result.
func (s *Scanner) ScanForPackages(root string, options Options) (pkgs []models.VarPackage, complete bool, err error) {
	complete = true
	err = walkPackages(root, options, func(path string, info os.FileInfo) {
		pkgs = append(pkgs, DescribeFile(path, info))
	}, func() { complete = false })
	return pkgs, complete && err == nil, err
}

// DescribeFile is what the name and the file system alone tell about a package file.
func DescribeFile(path string, info os.FileInfo) models.VarPackage {
	return models.VarPackage{
		FilePath:     path,
		FileName:     info.Name(),
		Size:         info.Size(),
		IsEnabled:    strings.HasSuffix(strings.ToLower(info.Name()), utils.EnabledPackageSuffix),
		CreationDate: info.ModTime().Format("2006-01-02T15:04:05Z07:00"),
	}
}

// walkPackages calls onPackage for every package file and onSkipped for
// everything that could not be read. Only an unreadable root is an error.
func walkPackages(root string, options Options, onPackage func(path string, info os.FileInfo), onSkipped func()) error {
	return filepath.Walk(root, func(path string, info os.FileInfo, err error) error {
		if info != nil && info.IsDir() && path != root {
			if options.TopLevelOnly || windowsSystemFolders[strings.ToLower(info.Name())] {
				return filepath.SkipDir
			}
		}
		if err != nil {
			if path == root {
				return err
			}
			onSkipped()
			return nil
		}
		if info.IsDir() {
			return nil
		}
		if _, isPackage := utils.PackageIdentity(info.Name()); isPackage {
			onPackage(path, info)
		}
		return nil
	})
}

// CountPackages returns the number of package files in the library folder.
func (s *Scanner) CountPackages(root string, options Options) (int, error) {
	count := 0
	err := walkPackages(root, options, func(string, os.FileInfo) { count++ }, func() {})
	return count, err
}
