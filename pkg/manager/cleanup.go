package manager

import (
	"context"
	"errors"

	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/discover"
	"yavam/pkg/services/jobs"
	"yavam/pkg/services/library"
)

// CleanupResult is what could go from a library.
type CleanupResult struct {
	// IsScanned is false if the library was never read to the end. Nothing is
	// suggested then, because packages could look unused.
	IsScanned bool              `json:"isScanned"`
	Findings  []actions.Finding `json:"findings"`
	// AreOwnFilesUnread is true while own files of the user may need something
	// without YAVAM knowing it.
	AreOwnFilesUnread bool `json:"areOwnFilesUnread"`
}

// FindCleanup suggests what could go from a library the viewer may change.
func (m *Manager) FindCleanup(_ context.Context, viewer Viewer, query actions.CleanupQuery) (CleanupResult, error) {
	catalog, err := m.catalogFor(viewer)
	if err != nil {
		return CleanupResult{}, err
	}
	if !catalog.MayChange(query.Library) {
		return CleanupResult{}, ErrPathNotAllowed
	}
	if !catalog.IsScanned(query.Library) {
		return CleanupResult{Findings: []actions.Finding{}}, nil
	}
	return CleanupResult{IsScanned: true, Findings: catalog.FindCleanup(query), AreOwnFilesUnread: catalog.IsOwnUseUnknown()}, nil
}

// FindFreeAgain asks the Hub which packages of a library it hands out for free.
func (m *Manager) FindFreeAgain(ctx context.Context, viewer Viewer, libraryPath string) (discover.FreeAgain, error) {
	catalog, err := m.onlineCatalogFor(viewer)
	if err != nil {
		return discover.FreeAgain{}, err
	}
	if !catalog.MayChange(libraryPath) {
		return discover.FreeAgain{}, ErrPathNotAllowed
	}
	return m.online.service.FindFreeAgain(ctx, catalog, libraryPath)
}

// deleteVerified deletes a file Cleanup suggested, if the reason still holds.
func (m *Manager) deleteVerified(ctx context.Context, item models.CleanupItem) error {
	if item.Kind.IsOnline() {
		if err := m.confirmObtainable(ctx, item.FilePath); err != nil {
			return err
		}
	}
	// Two cleanups must not each delete the copy the other one keeps.
	m.cleanupMu.Lock()
	defer m.cleanupMu.Unlock()
	if err := library.VerifyCleanup(item); err != nil {
		trouble := jobs.TroubleOf(err)
		switch {
		case errors.Is(err, library.ErrCopiesDiffer):
			trouble = jobs.Differs
		case trouble == jobs.Unlisted:
			trouble = jobs.Changed
		}
		return jobs.Because(trouble, err)
	}
	return m.trashExactly(item.FilePath)
}
