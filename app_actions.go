package main

import (
	"encoding/base64"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"yavam/pkg/manager"
	"yavam/pkg/models"
	"yavam/pkg/server"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/jobs"
	"yavam/pkg/services/ownfiles"
)

// connectManager passes on what changes in the background to whoever it concerns.
func (a *App) connectManager() {
	a.manager.OnJobsChanged = func(owner string) {
		if owner == jobs.Host {
			runtime.EventsEmit(a.ctx, "jobs:changed", a.manager.Jobs.List(jobs.Host))
			return
		}
		a.server.JobsChanged(owner)
	}
	a.manager.OnLibraryChanged = func(libraryPath string) {
		runtime.EventsEmit(a.ctx, "library:changed", models.ScanEvent{LibraryPath: libraryPath})
		a.server.LibraryContentChanged(libraryPath)
	}
	a.manager.OnLibrarySwitched = func(from, to string) {
		runtime.EventsEmit(a.ctx, "library:switched", map[string]string{"from": from, "to": to})
		a.librariesChanged()
	}
	a.manager.OnOwnFilesChanged = func() {
		runtime.EventsEmit(a.ctx, server.OwnFilesChangedEvent)
		a.server.OwnFilesChanged()
	}
	a.manager.OnTakenDownChanged = func() {
		runtime.EventsEmit(a.ctx, server.TakenDownChangedEvent)
		a.server.TakenDownChanged()
	}
	a.manager.RefreshOwnFiles()
}

// FindOwnFilesUsing says which scenes, looks and presets of the user would miss a package.
func (a *App) FindOwnFilesUsing(path string) (actions.OwnFilesAnswer, error) {
	return a.manager.OwnFilesUsing(a.manager.HostViewer(), path)
}

// GetOwnFileFolders lists where the user's own files are read, or could be.
func (a *App) GetOwnFileFolders() ([]ownfiles.Folder, error) {
	return a.manager.OwnFileFolders()
}

// ReadOwnFiles turns reading the own files in a folder on or off.
func (a *App) ReadOwnFiles(path string, isRead bool) error {
	return a.manager.ReadOwnFiles(path, isRead)
}

// RetryOwnFiles reads what could not be read before and returns when it is done.
func (a *App) RetryOwnFiles() ([]ownfiles.Folder, error) {
	return a.manager.RetryOwnFiles()
}

// GetOwnFilePicture returns the picture beside an own file as a data URL, or "".
func (a *App) GetOwnFilePicture(path string) string {
	picture, err := a.manager.OwnFilePicture(path)
	if err != nil {
		return ""
	}
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(picture)
}

// GetUsage says what decides whether packages are unused, besides their dependents.
func (a *App) GetUsage() (manager.Usage, error) {
	return a.manager.UsageFor(a.manager.HostViewer())
}

// GetTakenDown says which packages nobody can download any more.
func (a *App) GetTakenDown() (manager.TakenDown, error) {
	return a.manager.TakenDownFor(a.manager.HostViewer())
}

// PlanAction works out what a bulk action would do, without doing it.
func (a *App) PlanAction(request actions.Request) (*actions.Plan, error) {
	return a.manager.PlanAction(a.manager.HostViewer(), request)
}

// StartAction runs a bulk action for the copies the user confirmed and returns
// the job.
func (a *App) StartAction(request actions.Request, confirmed []string) (string, error) {
	return a.manager.StartAction(a.manager.HostViewer(), request, confirmed, nil)
}

// SaveAsZip asks where to save the packages and returns the job, or "" if the
// user changed their mind.
func (a *App) SaveAsZip(request actions.Request, confirmed []string) (string, error) {
	bundle, err := a.manager.PrepareBundle(a.manager.HostViewer(), request, confirmed)
	if err != nil {
		return "", err
	}
	target, err := a.askWhereToSave(bundle.Name)
	if err != nil || target == "" {
		return "", err
	}
	return a.manager.SaveBundle(jobs.Host, bundle, target, ""), nil
}

// GetJobs returns the jobs started at this computer.
func (a *App) GetJobs() []jobs.Status {
	return a.manager.Jobs.List(jobs.Host)
}

// GetUnfinishedJobs returns what would be cut off if YAVAM closed now, including
// the jobs of other devices.
func (a *App) GetUnfinishedJobs() []jobs.Status {
	return a.manager.Jobs.Unfinished()
}

// StopJob ends a job after undoing the file it is working on.
func (a *App) StopJob(id string) error { return a.manager.Jobs.Stop(jobs.Host, id) }

// ContinueJob does what an ended job left undone.
func (a *App) ContinueJob(id string) error { return a.manager.Jobs.Continue(jobs.Host, id) }

// DismissJob forgets an ended job.
func (a *App) DismissJob(id string) { a.manager.Jobs.Dismiss(jobs.Host, id) }
