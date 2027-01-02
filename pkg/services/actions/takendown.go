package actions

import "yavam/pkg/models"

// OnlineKnowledge is what is known about packages that left the internet.
type OnlineKnowledge interface {
	// FindTakenDown returns nil for packages that are not, and false if nobody can say.
	FindTakenDown(key string) (fact *models.TakenDown, isKnown bool)
}

// LostOnline is a package of a deletion that cannot be downloaded again.
type LostOnline struct {
	Key string `json:"key"`
	models.TakenDown
	// StaysIn are the libraries that keep this version, or else a newer one. If there are
	// none, the last copy goes.
	StaysIn      []string `json:"staysIn"`
	IsNewerThere bool     `json:"isNewerThere"`
}

// AddOnlineKnowledge lets plans for deletions warn about what cannot be replaced.
func (c *Catalog) AddOnlineKnowledge(known OnlineKnowledge) { c.online = known }

func (p *planner) describeLostOnline(removal *Removal, row *Row, going map[*Package]bool) {
	// An offer was looked up more recently than what was taken down.
	if p.online == nil || row.Package.IsCorrupt || p.isFreeAgain(row.Package) {
		return
	}
	fact, isKnown := p.online.FindTakenDown(row.Key)
	if !isKnown {
		removal.IsOnlineUnknown = true
	}
	if fact == nil {
		return
	}
	lost := LostOnline{Key: row.Key, TakenDown: *fact}
	lost.StaysIn = p.librariesKeeping(row.Package, going, func(version int) bool { return version == row.Package.version })
	if len(lost.StaysIn) == 0 {
		lost.StaysIn = p.librariesKeeping(row.Package, going, func(version int) bool { return version > row.Package.version })
		lost.IsNewerThere = len(lost.StaysIn) > 0
	}
	removal.TakenDown = append(removal.TakenDown, lost)
}

func (p *planner) librariesKeeping(pkg *Package, going map[*Package]bool, fits func(version int) bool) []string {
	keeping := []string{}
	for _, library := range p.libraries {
		for _, other := range library.own {
			if other.family == pkg.family && !other.IsCorrupt && !going[other] && fits(other.version) {
				keeping = append(keeping, library.Path)
				break
			}
		}
	}
	return keeping
}
