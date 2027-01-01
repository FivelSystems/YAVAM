package manager

import (
	"context"
	"errors"
	"io"
	"log"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"yavam/pkg/hub"
	"yavam/pkg/models"
	"yavam/pkg/services/actions"
	"yavam/pkg/services/config"
	"yavam/pkg/services/discover"
	"yavam/pkg/services/jobs"
	"yavam/pkg/utils"
)

// onlinePlanLimit bounds how long a plan waits for the Hub.
const onlinePlanLimit = 2 * time.Minute

// ErrOnlineOff is returned for anything that would contact the Hub before the
// person at the computer allowed it.
var ErrOnlineOff = errors.New("looking online is turned off")

// packageSource is where the files of online packages come from.
type packageSource interface {
	discover.Hub
	Download(ctx context.Context, id string, part *os.File, progress func(received int64)) error
	ConfirmSame(ctx context.Context, id string, local io.ReaderAt, size int64) (hub.FoundPackage, error)
	TryAgain()
}

// online is everything that needs the Hub. Nothing in it runs before it is asked.
type online struct {
	source  packageSource
	service *discover.Service
}

func newOnline(source packageSource) *online {
	return &online{source: source, service: discover.NewService(source)}
}

// IsOnline reports whether YAVAM may contact the Hub.
func (m *Manager) IsOnline() bool {
	return m.config != nil && m.config.Get().OnlineEnabled
}

// SetOnline lets YAVAM contact the Hub, or stops that.
func (m *Manager) SetOnline(isEnabled bool) error {
	return m.UpdateConfig(func(cfg *config.Config) { cfg.OnlineEnabled = isEnabled })
}

func (m *Manager) onlineCatalogFor(viewer Viewer) (*actions.Catalog, error) {
	if !m.IsOnline() {
		return nil, ErrOnlineOff
	}
	return m.catalogFor(viewer)
}

// BrowseOnline returns one page of online packages.
func (m *Manager) BrowseOnline(ctx context.Context, viewer Viewer, query discover.Query) (discover.Page, error) {
	catalog, err := m.onlineCatalogFor(viewer)
	if err != nil {
		return discover.Page{}, err
	}
	return m.online.service.Browse(ctx, catalog, query)
}

// CountOnline says how much a library could get online.
func (m *Manager) CountOnline(ctx context.Context, viewer Viewer, library string) (discover.Counts, error) {
	catalog, err := m.onlineCatalogFor(viewer)
	if err != nil {
		return discover.Counts{}, err
	}
	return m.online.service.Counts(ctx, catalog, library)
}

// DescribeOnline returns everything about one online package.
func (m *Manager) DescribeOnline(ctx context.Context, viewer Viewer, library, id string) (discover.Detail, error) {
	catalog, err := m.onlineCatalogFor(viewer)
	if err != nil {
		return discover.Detail{}, err
	}
	return m.online.service.Detail(ctx, catalog, library, id)
}

// FindMissing says where the dependencies can be had that a package's library
// lacks. Only with isOnline is the Hub asked.
func (m *Manager) FindMissing(ctx context.Context, viewer Viewer, path string, isOnline bool) ([]discover.Needed, error) {
	if isOnline && !m.IsOnline() {
		return nil, ErrOnlineOff
	}
	catalog, err := m.catalogFor(viewer)
	if err != nil {
		return nil, err
	}
	return m.online.service.FindMissing(ctx, catalog, path, isOnline)
}

// TryHubAgain is for when the user does not want to wait after a failure.
func (m *Manager) TryHubAgain() { m.online.source.TryAgain() }

// addOffers tells the catalog about the online packages of a request. Only an
// installation depends on the Hub; anything else goes on without it.
func (m *Manager) addOffers(catalog *actions.Catalog, request actions.Request) error {
	if !m.IsOnline() {
		if request.Mode == actions.Install && len(request.Offers) > 0 && len(request.Paths) == 0 {
			return ErrOnlineOff
		}
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), onlinePlanLimit)
	defer cancel()
	if request.Mode == actions.Delete {
		ids, err := m.idsToOffer(ctx, catalog, request)
		if err != nil {
			return err
		}
		catalog.AddOffers(m.online.service.KnownOffers(ids))
	}
	if len(request.Offers) == 0 {
		return nil
	}
	isInstalling := request.Mode == actions.Install
	offers, err := m.online.service.Offers(ctx, catalog, request.Offers, isInstalling && request.IncludeDependencies)
	if err != nil {
		if isInstalling {
			return err
		}
		log.Printf("[Manager] Planning without online packages: %v", err)
	}
	catalog.AddOffers(offers)
	return nil
}

// idsToOffer names the packages a deletion is about. If some go because they can be
// downloaded again, the Hub is asked about those and everything that comes along,
// unless it answered a short while ago. Without an answer the planner keeps them.
func (m *Manager) idsToOffer(ctx context.Context, catalog *actions.Catalog, request actions.Request) ([]string, error) {
	ids := catalog.IDsAt(request.Paths)
	isOnline := func(kind models.CleanupKind) bool { return kind == models.CleanupOnline }
	if !slices.ContainsFunc(slices.Collect(maps.Values(request.Cleanup)), isOnline) {
		return ids, nil
	}
	reached, err := catalog.Build(request)
	if err != nil {
		return nil, err
	}
	for _, row := range reached.Rows {
		ids = append(ids, actions.OfferID(row.Package.FileName))
	}
	if err := m.online.service.LookUp(ctx, ids); err != nil {
		log.Printf("[Manager] Could not check what the Hub offers: %v", err)
	}
	return ids, nil
}

// confirmObtainable is the last word before a file goes because it can be downloaded
// again: the Hub has to hand out the very same file, for free, at this moment.
func (m *Manager) confirmObtainable(ctx context.Context, path string) error {
	if !m.IsOnline() {
		return jobs.Because(jobs.Offline, ErrOnlineOff)
	}
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	name := filepath.Base(path)
	if strings.HasSuffix(strings.ToLower(name), utils.DisabledPackageSuffix) {
		name = utils.ToggledPackagePath(name)
	}
	found, err := m.online.source.ConfirmSame(ctx, actions.OfferID(name), file, info.Size())
	switch {
	case errors.Is(err, hub.ErrNotOffered) || errors.Is(err, hub.ErrNotSame):
		return jobs.Because(jobs.Unobtainable, err)
	case err != nil:
		return hubTrouble(ctx, err)
	case actions.IsPaid(found.License):
		return jobs.Because(jobs.Unobtainable, errors.New("the Hub asks money for it now"))
	}
	return nil
}

// downloadItem gets a package from the Hub.
func (m *Manager) downloadItem(row *actions.Row, c *actions.Copy) jobs.Item {
	target := filepath.Join(c.Library, row.Package.FileName)
	if c.Replaces != "" {
		target = c.Replaces
	}
	id := row.Package.Online.ID
	return jobs.Item{
		Name: row.Package.FileName, Key: target, Size: c.Size, Changes: target,
		Run: func(ctx context.Context, progress func(int64)) error {
			if !m.IsOnline() {
				return jobs.Because(jobs.Offline, ErrOnlineOff)
			}
			return m.writePackage(c, target, func(part *os.File) error {
				return hubTrouble(ctx, m.online.source.Download(ctx, id, part, progress))
			})
		},
	}
}

func hubTrouble(ctx context.Context, err error) error {
	switch {
	case err == nil || ctx.Err() != nil:
		return err
	case errors.Is(err, hub.ErrUnreachable):
		return jobs.Because(jobs.Offline, err)
	case errors.Is(err, hub.ErrNotOffered):
		return jobs.Because(jobs.Gone, err)
	case errors.Is(err, hub.ErrDamaged):
		return jobs.Because(jobs.Damaged, err)
	}
	return err
}

// writePackage makes the file of a planned copy. An unreadable file in its place
// goes to the Recycle Bin once the new one is complete.
func (m *Manager) writePackage(c *actions.Copy, target string, write func(part *os.File) error) error {
	if _, err := os.Lstat(utils.ToggledPackagePath(target)); err == nil {
		return jobs.Because(jobs.Taken, errors.New("the package is already there"))
	}
	if c.Replaces == "" {
		return jobs.WriteNew(target, write)
	}
	return jobs.WriteInPlaceOf(target, write, func() error { return m.deleteUnchanged(c.Replaces, c.ReplacesSize) })
}
