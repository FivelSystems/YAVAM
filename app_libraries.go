package main

import (
	"github.com/wailsapp/wails/v2/pkg/runtime"

	"yavam/pkg/filedialog"
	"yavam/pkg/gamefolder"
	"yavam/pkg/manager"
	"yavam/pkg/models"
	"yavam/pkg/services/jobs"
	"yavam/pkg/services/ownfiles"
)

// GetLibraries returns every library with its settings, in the chosen order.
func (a *App) GetLibraries() []models.Library {
	return a.manager.WithPauses(a.manager.Libraries())
}

// PlanLibrarySwitch says what switching a library to AddonPackages would do.
func (a *App) PlanLibrarySwitch(path string) (manager.SwitchPlan, error) {
	return a.manager.PlanSwitch(path)
}

// SwitchLibrary moves the files into AddonPackages and then makes the library read that
// folder. It returns the job, or "" if there was nothing to move.
func (a *App) SwitchLibrary(path string, moves []string) (string, error) {
	return a.manager.SwitchToPackages(path, moves)
}

// librariesChanged tells the window and other devices to read the libraries again.
func (a *App) librariesChanged() {
	runtime.EventsEmit(a.ctx, "libraries:changed")
	if a.server != nil {
		a.server.UpdateLibraries(a.manager.GetLibraries())
		a.server.LibrariesChanged()
	}
}

// AddLibrary adds a folder under the given name, which may be empty.
func (a *App) AddLibrary(path, label string) error {
	if err := a.manager.AddFolder(path, label); err != nil {
		return err
	}
	a.librariesChanged()
	return nil
}

// FolderCheck is what there is to know about a folder before it becomes a library.
type FolderCheck struct {
	gamefolder.Check
	// Game is the game next to the folder whose own files can be read along.
	Game string `json:"game"`
}

// CheckLibraryFolder says whether a folder can be a library, and why not.
func (a *App) CheckLibraryFolder(path string) FolderCheck {
	check := FolderCheck{Check: gamefolder.Look(path)}
	if !check.IsRefused {
		check.Game = ownfiles.Beside(path)
	}
	return check
}

// UpdateLibrary stores the name and permissions of a library. Locking it closes
// it on every device that had opened it.
func (a *App) UpdateLibrary(library models.Library) error {
	before, _ := a.manager.LibraryAt(library.Path)
	if err := a.manager.UpdateLibrary(library); err != nil {
		return err
	}
	if library.IsLocked && !before.IsLocked {
		a.lockAgain(library.Path)
	}
	if !library.IsVisible || !library.CanEdit {
		a.manager.Jobs.StopDevicesIn(library.Path)
	}
	a.librariesChanged()
	return nil
}

// SetLibraryPassword gives a library its own password, or removes it if empty.
// Devices have to open the library again.
func (a *App) SetLibraryPassword(path, password string) error {
	if err := a.manager.SetLibraryPassword(path, password); err != nil {
		return err
	}
	a.lockAgain(path)
	a.librariesChanged()
	return nil
}

func (a *App) lockAgain(path string) {
	a.manager.Jobs.StopDevicesIn(path)
	if a.server != nil {
		a.server.LockLibraryAgain(path)
	}
}

// MoveLibrary makes a library read another folder. No file is moved.
func (a *App) MoveLibrary(from, to string) error {
	if err := a.manager.MoveLibrary(from, to); err != nil {
		return err
	}
	a.librariesChanged()
	return nil
}

// DuplicateLibrary copies a library into an empty folder and returns the job.
func (a *App) DuplicateLibrary(path, target, label string) (string, error) {
	id, err := a.manager.DuplicateLibrary(path, target, label)
	if err != nil {
		return "", err
	}
	a.librariesChanged()
	return id, nil
}

// SaveLibraryAsZip asks where to save and returns the job, or "" if the user
// changed their mind.
func (a *App) SaveLibraryAsZip(path string) (string, error) {
	bundle, err := a.manager.BundleLibrary(path)
	if err != nil {
		return "", err
	}
	target, err := a.askWhereToSave(bundle.Name)
	if err != nil || target == "" {
		return "", err
	}
	return a.manager.SaveBundle(jobs.Host, bundle, target, bundle.Name), nil
}

func (a *App) askWhereToSave(name string) (string, error) {
	return a.nativeDialogs.open(func() (string, error) {
		return filedialog.SaveFile(filedialog.Options{Title: "Save as ZIP", FileName: name, Filter: zipFiles})
	})
}
