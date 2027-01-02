package manager

import (
	"strings"
	"sync"
	"time"

	"yavam/pkg/models"
	"yavam/pkg/utils"
)

// indexCacheLifetime bounds how long an idle copy of the index stays in memory.
const indexCacheLifetime = 2 * time.Minute

// indexCache keeps what was read from the index until something is written to the
// database. The window for bulk actions plans again after every tick, and reading
// a large index takes longer than planning.
type indexCache struct {
	mu        sync.Mutex
	version   int64
	byLibrary map[string][]models.VarPackage
	expiry    *time.Timer
}

// packagesOf returns a shared slice that must not be changed.
func (c *indexCache) packagesOf(version int64, libraryPath string, excluded []string, read func() ([]models.VarPackage, error)) ([]models.VarPackage, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.byLibrary == nil || c.version != version {
		c.version, c.byLibrary = version, make(map[string][]models.VarPackage)
	}
	key := strings.Join(append([]string{utils.CanonPath(libraryPath)}, excluded...), "|")
	packages, isKnown := c.byLibrary[key]
	if !isKnown {
		var err error
		if packages, err = read(); err != nil {
			return nil, err
		}
		c.byLibrary[key] = packages
	}
	if c.expiry == nil {
		c.expiry = time.AfterFunc(indexCacheLifetime, c.clear)
	} else {
		c.expiry.Reset(indexCacheLifetime)
	}
	return packages, nil
}

func (c *indexCache) clear() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.byLibrary = nil
}

func (m *Manager) indexedPackages(libraryPath string, excluded []string) ([]models.VarPackage, error) {
	read := func() ([]models.VarPackage, error) { return m.library.IndexedPackages(libraryPath, excluded...) }
	if m.db == nil {
		return read()
	}
	version, err := m.db.ChangeCount()
	if err != nil {
		return nil, err
	}
	return m.index.packagesOf(version, libraryPath, excluded, read)
}
