package actions

import (
	"slices"
	"strings"
)

// Removal is what people should know before files are deleted.
type Removal struct {
	// LastCopies are rows of packages that no library will hold afterwards, in any
	// version. Paid are those among them that may not be had again for free.
	LastCopies []string `json:"lastCopies"`
	Paid       []string `json:"paid"`
	// Again are last copies an official source offers for free in this very version.
	Again []string `json:"again"`
	// Broken are packages that lose something they depend on.
	Broken      []*User `json:"broken"`
	BrokenCount int     `json:"brokenCount"`
	// KeptForOthers counts files that stay because other packages depend on them.
	KeptForOthers int `json:"keptForOthers"`
	// Untouched are libraries that keep copies nobody asked to remove.
	Untouched []string `json:"untouched"`
	// KeptTwins are rows whose package stays in another folder of the same library.
	KeptTwins []string `json:"keptTwins"`
}

// paidLicenses must not be handed on, so their files are hard to replace.
var paidLicenses = []string{"PC", "PC EA"}

// IsPaid reports whether a license means that the package is sold.
func IsPaid(license string) bool {
	return slices.Contains(paidLicenses, strings.ToUpper(strings.TrimSpace(license)))
}

func (p *planner) describeRemoval() *Removal {
	removal := &Removal{LastCopies: []string{}, Paid: []string{}, Again: []string{}, Broken: []*User{}, Untouched: []string{}, KeptTwins: []string{}}
	going := make(map[*Package]bool)
	for _, row := range p.order {
		for _, c := range row.Copies {
			if c.State == Run {
				going[c.pkg] = true
			}
		}
	}
	staying := make(map[string]bool)
	for _, library := range p.libraries {
		for _, pkg := range library.own {
			if !going[pkg] && !pkg.IsCorrupt {
				staying[pkg.family] = true
			}
		}
	}

	broken := make(map[string]bool)
	for _, row := range p.order {
		isGoing, hasTwin := false, false
		for _, c := range row.Copies {
			switch {
			case c.State == Run:
				isGoing = true
				hasTwin = hasTwin || slices.ContainsFunc(p.library(c.Library).byKey[row.Key], func(other *Package) bool {
					return !going[other] && !other.IsCorrupt
				})
				removal.addBroken(c, broken)
			case c.State == Skip && c.UserCount > 0:
				removal.KeptForOthers++
			}
		}
		if !isGoing {
			continue
		}
		for _, c := range row.Copies {
			if c.State == Available && !slices.Contains(removal.Untouched, c.Library) {
				removal.Untouched = append(removal.Untouched, c.Library)
			}
		}
		if hasTwin {
			removal.KeptTwins = append(removal.KeptTwins, row.Key)
		}
		if !staying[row.Package.family] && !row.Package.IsCorrupt {
			removal.LastCopies = append(removal.LastCopies, row.Key)
			if IsPaid(row.Package.LicenseType) {
				removal.Paid = append(removal.Paid, row.Key)
			} else if p.isOfferedAgain(row.Package) {
				removal.Again = append(removal.Again, row.Key)
			}
		}
	}
	return removal
}

func (r *Removal) addBroken(c *Copy, seen map[string]bool) {
	for _, user := range c.Users {
		if seen[user.Path] {
			continue
		}
		seen[user.Path] = true
		r.BrokenCount++
		if len(r.Broken) < maxUsersNamed {
			r.Broken = append(r.Broken, user)
		}
	}
}

func (p *planner) isOfferedAgain(pkg *Package) bool {
	return slices.ContainsFunc(p.offers[pkg.family], func(offer *Package) bool {
		return offer.Online.CanDownload && offer.key == pkg.key
	})
}
