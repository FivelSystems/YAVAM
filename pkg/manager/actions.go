package manager

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	yavamfs "yavam/pkg/fs"
	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/jobs"
	"yavam/pkg/utils"
)

var (
	// ErrNothingToDo means that the files changed since the plan was shown.
	ErrNothingToDo = errors.New("nothing is left to do: the packages changed in the meantime")
	// ErrLibraryBusy means that an unfinished job works with the library.
	ErrLibraryBusy = errors.New("this library is being worked on: wait for it to finish, or stop it")
)

// Viewer is whoever asks for something, with the libraries they can look into.
// The permissions in those libraries are the ones that count for them.
type Viewer struct {
	Owner     string // of the jobs they start; see jobs.Host
	Libraries []models.Library
	// ClosedFoldersIn names libraries inside another one that they cannot look into.
	ClosedFoldersIn func(libraryPath string) []string
	// SeesOwnFiles is only true at the computer. Other devices learn that own files
	// use a package, never which or how many.
	SeesOwnFiles bool
}

// HostViewer is the person at the computer, who may do everything.
func (m *Manager) HostViewer() Viewer {
	libraries := m.Libraries()
	for i := range libraries {
		libraries[i].CanEdit, libraries[i].CanDownload, libraries[i].CanDownloadMany = true, true, true
		libraries[i].HasBundleLimit = false
	}
	return Viewer{Owner: jobs.Host, Libraries: libraries, SeesOwnFiles: true}
}

func (m *Manager) catalogFor(viewer Viewer) (*actions.Catalog, error) {
	sources := make([]actions.Library, 0, len(viewer.Libraries))
	for _, library := range viewer.Libraries {
		var closed []string
		if viewer.ClosedFoldersIn != nil {
			closed = viewer.ClosedFoldersIn(library.Path)
		}
		packages, err := m.indexedPackages(library.Path, closed)
		if err != nil {
			return nil, err
		}
		sources = append(sources, actions.Library{Library: library, Packages: packages, OwnerOf: innermostOf(viewer.Libraries)})
	}
	catalog := actions.NewCatalog(sources, nil)
	if m.ownFiles != nil {
		catalog.AddOwnFiles(m.ownFiles.Snapshot(m.GetLibraries()), viewer.SeesOwnFiles)
	}
	return catalog, nil
}

// RefreshOwnFiles looks for changes in the user's own files in the background.
func (m *Manager) RefreshOwnFiles() {
	if m.ownFiles != nil {
		m.ownFiles.Snapshot(m.GetLibraries())
	}
}

// OwnFilesUsing says which own files of the user would miss a package.
func (m *Manager) OwnFilesUsing(viewer Viewer, path string) (actions.OwnFilesAnswer, error) {
	catalog, err := m.catalogFor(viewer)
	if err != nil {
		return actions.OwnFilesAnswer{}, err
	}
	return catalog.OwnFilesUsing(path), nil
}

// innermostOf returns a function that finds the library a file belongs to when
// one library lies inside another.
func innermostOf(libraries []models.Library) func(path string) string {
	return func(path string) string {
		owner := ""
		for _, library := range libraries {
			if len(library.Path) > len(owner) && utils.IsInsideFolder(path, library.Path) {
				owner = library.Path
			}
		}
		return owner
	}
}

// PlanAction works out what a bulk action would do for the viewer right now.
func (m *Manager) PlanAction(viewer Viewer, request actions.Request) (*actions.Plan, error) {
	catalog, err := m.catalogFor(viewer)
	if err != nil {
		return nil, err
	}
	if err := m.addOffers(catalog, request); err != nil {
		return nil, err
	}
	if request.Mode == actions.Install {
		for _, target := range request.Targets {
			if m.PauseOf(target).IsRefused {
				catalog.PauseAdding(target)
			}
		}
	}
	return catalog.Build(request)
}

// planConfirmed plans again and keeps only what the user saw and agreed to. Files
// that came up since are left out, and so are those that may not be touched now.
func (m *Manager) planConfirmed(viewer Viewer, request actions.Request, confirmed []string) (*actions.Plan, error) {
	plan, err := m.PlanAction(viewer, request)
	if err != nil {
		return nil, err
	}
	agreed := make(map[string]bool, len(confirmed))
	for _, key := range confirmed {
		agreed[key] = true
	}
	isAnythingLeft := false
	for _, row := range plan.Rows {
		row.Copies = slices.DeleteFunc(row.Copies, func(c *actions.Copy) bool { return c.State != actions.Run || !agreed[c.Key] })
		isAnythingLeft = isAnythingLeft || len(row.Copies) > 0
	}
	if !isAnythingLeft {
		return nil, ErrNothingToDo
	}
	return plan, nil
}

// StartAction runs a bulk action as a job, for the copies whose keys the user
// confirmed. onFinished, if given, learns which items were done.
func (m *Manager) StartAction(viewer Viewer, request actions.Request, confirmed []string, onFinished func([]jobs.Item)) (string, error) {
	var itemFor func(row *actions.Row, c *actions.Copy) jobs.Item
	switch request.Mode {
	case actions.Enable, actions.Disable:
		itemFor = toggleItem
	case actions.Delete:
		itemFor = m.deleteItem
	case actions.Install:
		itemFor = m.installItem
	default:
		return "", actions.ErrUnknownMode
	}
	plan, err := m.planConfirmed(viewer, request, confirmed)
	if err != nil {
		return "", err
	}

	job := jobs.Plan{Owner: viewer.Owner, Kind: string(request.Mode), Lane: jobs.Disk}
	for _, row := range plan.Rows {
		for _, c := range row.Copies {
			job.Items = append(job.Items, itemFor(row, c))
			if row.Package.Online != nil {
				job.Lane = jobs.Online
			}
			if !slices.Contains(job.Targets, c.Library) {
				job.Targets = append(job.Targets, c.Library)
			}
			source := row.Package.Library
			if request.Mode == actions.Install && source != "" && !slices.Contains(job.Sources, source) {
				job.Sources = append(job.Sources, source)
			}
		}
	}
	job.OnEnd = func(finished []jobs.Item) {
		m.indexFinished(finished)
		if onFinished != nil {
			onFinished(finished)
		}
	}
	return m.Jobs.Start(job), nil
}

func (m *Manager) indexFinished(finished []jobs.Item) {
	paths := make([]string, 0, len(finished))
	for _, item := range finished {
		if item.Changes != "" {
			paths = append(paths, item.Changes)
		}
	}
	m.packageFilesChanged(paths)
}

func itemOf(row *actions.Row, c *actions.Copy) jobs.Item {
	return jobs.Item{Name: row.Package.FileName, Key: c.Path, Size: c.Size, Changes: c.Path}
}

func toggleItem(row *actions.Row, c *actions.Copy) jobs.Item {
	item := itemOf(row, c)
	item.Run = func(context.Context, func(int64)) error {
		return jobs.MoveWithoutReplacing(c.Path, utils.ToggledPackagePath(c.Path))
	}
	return item
}

func (m *Manager) deleteItem(row *actions.Row, c *actions.Copy) jobs.Item {
	item := itemOf(row, c)
	item.Run = func(ctx context.Context, _ func(int64)) error {
		if c.Cleanup != "" {
			return m.deleteVerified(ctx, models.CleanupItem{FilePath: c.Path, Kind: c.Cleanup, Size: c.Size, KeeperPath: c.Keeper})
		}
		return m.deleteUnchanged(c.Path, c.Size)
	}
	return item
}

// deleteUnchanged deletes a file only if it still is what the user saw.
func (m *Manager) deleteUnchanged(path string, size int64) error {
	info, err := os.Lstat(path)
	if err != nil {
		return err
	}
	if info.Size() != size {
		return jobs.Because(jobs.Changed, errors.New("the file changed since it was last read"))
	}
	return m.trashExactly(path)
}

func (m *Manager) trashExactly(path string) error {
	err := m.system.DeleteExactToTrash(path)
	switch {
	case errors.Is(err, yavamfs.ErrFileNotFound):
		return jobs.Because(jobs.Gone, err)
	case errors.Is(err, yavamfs.ErrUnsafeRecycleBinVolume):
		return jobs.Because(jobs.NoBin, err)
	}
	return err
}

func (m *Manager) installItem(row *actions.Row, c *actions.Copy) jobs.Item {
	if row.Package.Online != nil {
		return m.downloadItem(row, c)
	}
	target := filepath.Join(c.Library, filepath.Base(c.Path))
	if c.Replaces != "" {
		target = c.Replaces
	}
	item := itemOf(row, c)
	item.Changes = target
	item.Run = func(ctx context.Context, progress func(int64)) error {
		return m.writePackage(c, target, func(part *os.File) error {
			return jobs.CopyInto(ctx, part, c.Path, progress)
		})
	}
	return item
}

// packageFilesChanged updates the index of every library that holds the files and
// says so to whoever is looking at them.
func (m *Manager) packageFilesChanged(paths []string) {
	for _, library := range m.Libraries() {
		var changed []string
		for _, path := range paths {
			isCovered := library.IncludeSubfolders || utils.CanonPath(filepath.Dir(path)) == utils.CanonPath(library.Path)
			if isCovered && utils.IsInsideFolder(path, library.Path) {
				changed = append(changed, path)
			}
		}
		if len(changed) == 0 {
			continue
		}
		m.reindex(library.Path, changed)
		if m.OnLibraryChanged != nil {
			m.OnLibraryChanged(library.Path)
		}
	}
}

// BundleName suggests a file name for a ZIP: that of the only picked package, or one with the date.
func BundleName(plan *actions.Plan) string {
	var picked []*actions.Row
	for _, row := range plan.Rows {
		if row.Parent == "" && len(row.Copies) > 0 {
			picked = append(picked, row)
		}
	}
	name := "YAVAM packages " + time.Now().Format("2006-01-02 15-04")
	if len(picked) == 1 {
		name = strings.TrimSuffix(picked[0].Package.FileName, filepath.Ext(picked[0].Package.FileName))
	}
	return name + ".zip"
}
