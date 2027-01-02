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
	// KeptForOthers counts files that stay because other packages or own files of
	// the user need them. KeptUnread stay because not all own files were read.
	KeptForOthers int `json:"keptForOthers"`
	KeptUnread    int `json:"keptUnread"`
	// Own is what the user's own files lose.
	Own OwnLoss `json:"own"`
	// Untouched are libraries that keep copies nobody asked to remove.
	Untouched []string `json:"untouched"`
	// KeptTwins are rows whose package stays in another folder of the same library.
	KeptTwins []string `json:"keptTwins"`
	// TakenDown are packages that no online source has any more.
	TakenDown []LostOnline `json:"takenDown"`
	// IsOnlineUnknown is true if nobody can say that for all of them.
	IsOnlineUnknown bool `json:"isOnlineUnknown"`
	// UnreadIn are libraries that were never read completely, so a copy may be in them.
	UnreadIn []string `json:"unreadIn"`
	// IsPartial is true if there are libraries that the person asking cannot look into.
	IsPartial bool `json:"isPartial"`
}

// paidLicenses must not be handed on, so their files are hard to replace.
var paidLicenses = []string{"PC", "PC EA"}

// IsPaid reports whether a license means that the package is sold.
func IsPaid(license string) bool {
	return slices.Contains(paidLicenses, strings.ToUpper(strings.TrimSpace(license)))
}

func (p *planner) describeRemoval() *Removal {
	removal := &Removal{LastCopies: []string{}, Paid: []string{}, Again: []string{}, Broken: []*User{}, Untouched: []string{}, KeptTwins: []string{}, TakenDown: []LostOnline{}, UnreadIn: []string{}}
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
		if library.LastScannedAt == 0 {
			removal.UnreadIn = append(removal.UnreadIn, library.Path)
		}
		for _, pkg := range library.own {
			if !going[pkg] && !pkg.IsCorrupt {
				staying[pkg.family] = true
			}
		}
	}

	broken := make(map[string]bool)
	var lost loss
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
				lost.add(c.loss)
			case c.State == Skip && (c.UserCount > 0 || c.OwnUse != nil):
				removal.KeptForOthers++
			case c.State == Skip && c.Reason == OwnFilesUnread:
				removal.KeptUnread++
			}
		}
		if !isGoing {
			continue
		}
		p.describeLostOnline(removal, row, going)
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
			} else if p.isFreeAgain(row.Package) {
				removal.Again = append(removal.Again, row.Key)
			}
		}
	}
	lost.away = slices.DeleteFunc(lost.away, func(file *OwnFile) bool { return slices.Contains(lost.here, file) })
	removal.Own = OwnLoss{Here: p.describeOwn(lost.here), Away: p.describeOwn(lost.away), Spare: append([]string{}, lost.spare...)}
	return removal
}

func (l *loss) add(other loss) {
	l.here = union(l.here, other.here)
	l.away = union(l.away, other.away)
	l.spare = union(l.spare, other.spare)
}

func union[T comparable](all, more []T) []T {
	for _, item := range more {
		if !slices.Contains(all, item) {
			all = append(all, item)
		}
	}
	return all
}

func (r *Removal) addBroken(c *Copy, seen map[string]bool) {
	for _, user := range c.users {
		if seen[user.Path] {
			continue
		}
		seen[user.Path] = true
		r.BrokenCount++
		if len(r.Broken) < maxUsersNamed {
			r.Broken = append(r.Broken, userOf(user))
		}
	}
}
