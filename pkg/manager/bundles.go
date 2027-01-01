package manager

import (
	"archive/zip"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"path/filepath"

	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/jobs"
	"yavam/pkg/utils"
)

const (
	kindZip       = "zip"
	kindDuplicate = "duplicate"

	// dependenciesFolder keeps what only came along apart from the picked packages in a ZIP.
	dependenciesFolder = "Dependencies"
)

var (
	// ErrOverLimit means that a download takes more packages than a library allows.
	ErrOverLimit = errors.New("this is more than the library allows in one download")
	// ErrFolderNotEmpty protects folders that hold something already.
	ErrFolderNotEmpty = errors.New("choose an empty folder")
	// ErrNoSpace is reported before a copy starts.
	ErrNoSpace = errors.New("there is not enough space on that drive")
)

// bundleEntry is one file of a ZIP.
type bundleEntry struct {
	path string
	name string // inside the ZIP, with forward slashes
	size int64
}

// Bundle is a checked set of files, ready to be written as one ZIP.
type Bundle struct {
	Name      string
	entries   []bundleEntry
	libraries []string
}

// Single returns the file if the bundle holds just one, which needs no ZIP.
func (b *Bundle) Single() (file, name string, ok bool) {
	if len(b.entries) != 1 {
		return "", "", false
	}
	return b.entries[0].path, path.Base(b.entries[0].name), true
}

// Files returns the names of the packages in the bundle.
func (b *Bundle) Files() []string {
	names := make([]string, len(b.entries))
	for i, entry := range b.entries {
		names[i] = filepath.Base(entry.path)
	}
	return names
}

// PrepareBundle checks a download against everything the viewer may do.
func (m *Manager) PrepareBundle(viewer Viewer, request actions.Request, confirmed []string) (*Bundle, error) {
	request.Mode = actions.Download
	plan, err := m.planConfirmed(viewer, request, confirmed)
	if err != nil {
		return nil, err
	}
	// The user may have confirmed less than what the plan would take, so the use of
	// the limits is counted again from what is left.
	if actions.IsOverLimit(plan, viewer.Libraries) {
		return nil, ErrOverLimit
	}
	bundle := &Bundle{Name: BundleName(plan)}
	for _, row := range plan.Rows {
		name := row.Package.FileName
		if row.Parent != "" {
			name = path.Join(dependenciesFolder, name)
		}
		for _, c := range row.Copies {
			bundle.entries = append(bundle.entries, bundleEntry{path: c.Path, name: name, size: c.Size})
			bundle.libraries = append(bundle.libraries, c.Library)
		}
	}
	return bundle, nil
}

// WriteTo writes the ZIP. Packages are compressed already, so they are only stored.
func (b *Bundle) WriteTo(ctx context.Context, target io.Writer, progress func(bytes int64)) error {
	archive := zip.NewWriter(target)
	var before int64
	for _, entry := range b.entries {
		if err := addToArchive(ctx, archive, entry, func(bytes int64) { progress(before + bytes) }); err != nil {
			return fmt.Errorf("%s: %w", entry.name, err)
		}
		before += entry.size
	}
	return archive.Close()
}

func addToArchive(ctx context.Context, archive *zip.Writer, entry bundleEntry, progress func(int64)) error {
	file, err := os.Open(entry.path)
	if err != nil {
		return err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() {
		return errors.New("this is not a regular file")
	}
	writer, err := archive.CreateHeader(&zip.FileHeader{Name: entry.name, Method: zip.Store, Modified: info.ModTime()})
	if err != nil {
		return err
	}
	return jobs.CopyStream(ctx, writer, file, progress)
}

// SaveBundle writes the ZIP to a path the user chose and agreed to replace.
func (m *Manager) SaveBundle(owner string, bundle *Bundle, target, subject string) string {
	var size int64
	for _, entry := range bundle.entries {
		size += entry.size
	}
	return m.Jobs.Start(jobs.Plan{
		Owner: owner, Kind: kindZip, Subject: subject, Lane: jobs.Disk, Sources: bundle.libraries,
		Items: []jobs.Item{{Name: filepath.Base(target), Size: size, Run: func(ctx context.Context, progress func(int64)) error {
			return jobs.ReplaceWhole(target, func(file io.Writer) error { return bundle.WriteTo(ctx, file, progress) })
		}}},
	})
}

// BundleLibrary gathers every package of a library, keeping its folders.
func (m *Manager) BundleLibrary(path string) (*Bundle, error) {
	library, packages, err := m.packagesOnDisk(path)
	if err != nil {
		return nil, err
	}
	bundle := &Bundle{Name: libraryName(library) + ".zip", libraries: []string{library.Path}}
	for _, pkg := range packages {
		relative, err := filepath.Rel(library.Path, pkg.FilePath)
		if err != nil {
			return nil, err
		}
		bundle.entries = append(bundle.entries, bundleEntry{path: pkg.FilePath, name: filepath.ToSlash(relative), size: pkg.Size})
	}
	if len(bundle.entries) == 0 {
		return nil, ErrNothingToDo
	}
	return bundle, nil
}

func libraryName(library models.Library) string {
	if library.Label != "" {
		return library.Label
	}
	return filepath.Base(library.Path)
}

// packagesOnDisk lists a library from the disk, because a copy of a whole library
// has to be complete.
func (m *Manager) packagesOnDisk(path string) (models.Library, []models.VarPackage, error) {
	library, found := m.LibraryAt(path)
	if !found || utils.CanonPath(library.Path) != utils.CanonPath(path) {
		return models.Library{}, nil, ErrPathNotAllowed
	}
	packages, isComplete, err := m.library.ListFiles(library.Path)
	if err == nil && !isComplete {
		err = errors.New("some folders of this library cannot be read")
	}
	return library, packages, err
}

// DuplicateLibrary copies every package of a library into an empty folder and
// adds that as a library of its own, hidden from other devices.
func (m *Manager) DuplicateLibrary(path, target, label string) (string, error) {
	library, packages, err := m.packagesOnDisk(path)
	if err != nil {
		return "", err
	}
	if utils.IsInsideFolder(target, library.Path) {
		return "", errors.New("choose a folder outside this library")
	}
	if err := requireEmptyFolder(target); err != nil {
		return "", err
	}
	var size int64
	for _, pkg := range packages {
		size += pkg.Size
	}
	if space, err := m.GetDiskSpace(target); err == nil && space.Free < uint64(size) {
		return "", ErrNoSpace
	}
	if err := m.AddLibrary(target); err != nil {
		return "", err
	}
	if err := m.UpdateLibrary(models.Library{
		Path: target, Label: label, IncludeSubfolders: library.IncludeSubfolders, CanDownload: true,
		HasBundleLimit: library.HasBundleLimit, BundleLimit: library.BundleLimit, BundleCountsDependencies: library.BundleCountsDependencies,
	}); err != nil {
		return "", errors.Join(err, m.RemoveLibrary(target))
	}

	job := jobs.Plan{Owner: jobs.Host, Kind: kindDuplicate, Subject: libraryName(library), Lane: jobs.Disk, Sources: []string{library.Path}, Targets: []string{target}, OnEnd: m.indexFinished}
	for _, pkg := range packages {
		relative, err := filepath.Rel(library.Path, pkg.FilePath)
		if err != nil {
			return "", err
		}
		copied := filepath.Join(target, relative)
		job.Items = append(job.Items, jobs.Item{
			Name: pkg.FileName, Key: pkg.FilePath, Size: pkg.Size, Changes: copied,
			Run: func(ctx context.Context, progress func(int64)) error {
				if err := os.MkdirAll(filepath.Dir(copied), 0o755); err != nil {
					return err
				}
				return jobs.CopyFile(ctx, pkg.FilePath, copied, progress)
			},
		})
	}
	return m.Jobs.Start(job), nil
}

func requireEmptyFolder(path string) error {
	if !filepath.IsAbs(path) {
		return ErrNotAFolder
	}
	entries, err := os.ReadDir(path)
	if err != nil {
		return ErrNotAFolder
	}
	if len(entries) > 0 {
		return ErrFolderNotEmpty
	}
	return nil
}
