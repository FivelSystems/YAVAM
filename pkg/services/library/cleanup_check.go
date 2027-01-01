package library

import (
	"archive/zip"
	"bytes"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"yavam/pkg/models"
	"yavam/pkg/parser"
	"yavam/pkg/utils"
)

// ErrCleanupRefused wraps every reason a file is left alone although Cleanup suggested it.
var ErrCleanupRefused = errors.New("left alone")

// ErrCopiesDiffer is the refusal for two files that only looked like copies.
var ErrCopiesDiffer = fmt.Errorf("%w: its contents differ from the copy to keep", ErrCleanupRefused)

const compareBufferBytes = 1 << 20

func refuseCleanup(reason string) error {
	return fmt.Errorf("%w: %s", ErrCleanupRefused, reason)
}

func refuseCleanupAfter(err error, reason string) error {
	return fmt.Errorf("%w: %s: %w", ErrCleanupRefused, reason, err)
}

// VerifyCleanup confirms that what Cleanup suggested about a file is still true.
// The suggestion comes from the last scan, so the disk is the only authority here.
// Callers validate both paths against the configured libraries first. A missing
// file is reported with an error matching fs.ErrNotExist.
func VerifyCleanup(item models.CleanupItem) error {
	if _, ok := utils.PackageIdentity(filepath.Base(item.FilePath)); !ok {
		return refuseCleanup("it is not a package file")
	}
	info, err := os.Lstat(item.FilePath)
	if errors.Is(err, fs.ErrNotExist) {
		return err
	}
	if err != nil {
		return refuseCleanup("it could not be checked")
	}
	if !info.Mode().IsRegular() {
		return refuseCleanup("it is not a regular file")
	}
	if info.Size() != item.Size {
		return refuseCleanup("it changed since the last scan")
	}

	switch item.Kind {
	case models.CleanupOnline:
		return nil
	case models.CleanupCorrupt:
		return verifyUnreadable(item.FilePath, info.Size())
	case models.CleanupDuplicate, models.CleanupObsolete:
		if item.KeeperPath == "" {
			return nil
		}
	default:
		return refuseCleanup("the reason for removing it is unknown")
	}

	if err := verifyKeeperExists(item, info); err != nil {
		return err
	}
	if item.Kind == models.CleanupDuplicate {
		return verifyIdentical(item.FilePath, item.KeeperPath)
	}
	return verifyNewer(item.FilePath, item.KeeperPath)
}

// verifyUnreadable tells a broken archive apart from a file that merely cannot
// be opened right now, such as one that another program is still writing.
func verifyUnreadable(path string, size int64) error {
	file, err := os.Open(path)
	if err != nil {
		return refuseCleanupAfter(err, "it could not be checked because it is in use")
	}
	defer file.Close()

	_, err = zip.NewReader(file, size)
	if err == nil {
		return refuseCleanup("it can be read now")
	}
	var readFailure *fs.PathError
	if errors.As(err, &readFailure) {
		return refuseCleanup("it could not be checked")
	}
	return nil
}

func verifyKeeperExists(item models.CleanupItem, info os.FileInfo) error {
	keeper, err := os.Lstat(item.KeeperPath)
	if err != nil || !keeper.Mode().IsRegular() {
		return refuseCleanup("the file to keep instead is gone")
	}
	if os.SameFile(info, keeper) {
		return refuseCleanup("it is the same file as the one to keep")
	}
	return nil
}

func verifyIdentical(path, keeperPath string) error {
	same, err := haveSameContent(path, keeperPath)
	if err != nil {
		return refuseCleanupAfter(err, "it could not be compared with the copy to keep")
	}
	if !same {
		return ErrCopiesDiffer
	}
	return nil
}

func haveSameContent(pathA, pathB string) (bool, error) {
	fileA, err := os.Open(pathA)
	if err != nil {
		return false, err
	}
	defer fileA.Close()
	fileB, err := os.Open(pathB)
	if err != nil {
		return false, err
	}
	defer fileB.Close()

	bufferA, bufferB := make([]byte, compareBufferBytes), make([]byte, compareBufferBytes)
	for {
		readA, errA := io.ReadFull(fileA, bufferA)
		readB, errB := io.ReadFull(fileB, bufferB)
		if !bytes.Equal(bufferA[:readA], bufferB[:readB]) {
			return false, nil
		}
		endA, endB := isEndOfFile(errA), isEndOfFile(errB)
		switch {
		case errA != nil && !endA:
			return false, errA
		case errB != nil && !endB:
			return false, errB
		case endA || endB:
			return endA && endB, nil
		}
	}
}

func isEndOfFile(err error) bool {
	return errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF)
}

func verifyNewer(path, keeperPath string) error {
	old, err := readPackageMeta(path)
	if err != nil {
		return refuseCleanup("it can no longer be read")
	}
	newer, err := readPackageMeta(keeperPath)
	if err != nil {
		return refuseCleanup("the newer version cannot be read")
	}
	if !strings.EqualFold(old.Creator, newer.Creator) || !strings.EqualFold(old.PackageName, newer.PackageName) {
		return refuseCleanup("the newer version is a different package")
	}
	oldVersion, oldErr := strconv.Atoi(old.Version)
	newVersion, newErr := strconv.Atoi(newer.Version)
	if oldErr != nil || newErr != nil || newVersion <= oldVersion {
		return refuseCleanup("there is no newer version of it")
	}
	return nil
}

// readPackageMeta identifies a package the way a scan does: meta.json first,
// then the file name for whatever it leaves out.
func readPackageMeta(path string) (models.MetaJSON, error) {
	meta, _, _, err := parser.ParseVarMetadataWithOptions(path, parser.ParseOptions{})
	if err != nil {
		return models.MetaJSON{}, err
	}
	named := models.VarPackage{FileName: filepath.Base(path)}
	ensureMetaFromFilename(&named)
	if meta.Creator == "" {
		meta.Creator = named.Meta.Creator
	}
	if meta.PackageName == "" {
		meta.PackageName = named.Meta.PackageName
	}
	if meta.Version == "" {
		meta.Version = named.Meta.Version
	}
	return meta, nil
}
