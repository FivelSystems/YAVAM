package main

import (
	"github.com/wailsapp/wails/v2/pkg/runtime"

	"yavam/pkg/server"
	"yavam/pkg/services/discover"
)

// IsOnline reports whether YAVAM may contact the Virt-A-Mate Hub.
func (a *App) IsOnline() bool { return a.manager.IsOnline() }

// SetOnline allows or stops contacting the Hub. Other devices follow.
func (a *App) SetOnline(isEnabled bool) error {
	if err := a.manager.SetOnline(isEnabled); err != nil {
		return err
	}
	runtime.EventsEmit(a.ctx, server.OnlineChangedEvent, isEnabled)
	if a.server != nil {
		a.server.OnlineChanged(isEnabled)
	}
	return nil
}

// BrowseOnline returns one page of online packages.
func (a *App) BrowseOnline(query discover.Query) (discover.Page, error) {
	return a.manager.BrowseOnline(a.ctx, a.manager.HostViewer(), query)
}

// CountOnline says how many missing packages and updates a library could get.
func (a *App) CountOnline(library string) (discover.Counts, error) {
	return a.manager.CountOnline(a.ctx, a.manager.HostViewer(), library)
}

// DescribeOnline returns everything about one online package.
func (a *App) DescribeOnline(library, id string) (discover.Detail, error) {
	return a.manager.DescribeOnline(a.ctx, a.manager.HostViewer(), library, id)
}

// FindMissing says where the missing dependencies of a package can be had.
func (a *App) FindMissing(path string, isOnline bool) ([]discover.Needed, error) {
	return a.manager.FindMissing(a.ctx, a.manager.HostViewer(), path, isOnline)
}

// TryHubAgain asks the Hub again right after it did not answer.
func (a *App) TryHubAgain() { a.manager.TryHubAgain() }
