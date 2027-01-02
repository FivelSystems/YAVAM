package models

// TakenDown is a package version that an online source once had, while no source has
// it or a newer one any more.
type TakenDown struct {
	Source string `json:"source"`
	// LastSeen is in Unix seconds. It is 0 if the version was gone before YAVAM first looked.
	LastSeen int64 `json:"lastSeen"`
	// Older is the newest version that is still online, if any. It is always an older one.
	Older string `json:"older"`
}
