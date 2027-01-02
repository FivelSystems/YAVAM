package models

// Library is a configured folder of packages with what its owner decided about
// it. It carries whether a password exists, never the password or its hash.
type Library struct {
	Path              string `json:"path"`
	Label             string `json:"label"` // empty shows the folder's name
	IncludeSubfolders bool   `json:"includeSubfolders"`

	// What signed-in devices may do. The computer YAVAM runs on is never limited.
	IsVisible       bool `json:"isVisible"`
	IsLocked        bool `json:"isLocked"`
	HasPassword     bool `json:"hasPassword"`
	CanEdit         bool `json:"canEdit"`
	CanDownload     bool `json:"canDownload"`
	CanDownloadMany bool `json:"canDownloadMany"`

	// Limits for downloading many packages at once as one ZIP.
	HasBundleLimit           bool `json:"hasBundleLimit"`
	BundleLimit              int  `json:"bundleLimit"`
	BundleCountsDependencies bool `json:"bundleCountsDependencies"`

	// LastScannedAt is when the whole library was last read, in Unix seconds.
	// 0 means the index may have gaps.
	LastScannedAt int64 `json:"lastScannedAt"`

	// Pause is what the folder is to the game ("game", "content" or "above") if nothing
	// can be added because the game would not load it. CanSwitch is set if there is an
	// AddonPackages folder to switch to. Only lists that are shown fill these in.
	Pause     string `json:"pause"`
	CanSwitch bool   `json:"canSwitch"`
}

// LibrarySummary is what the index knows about a library as a whole.
type LibrarySummary struct {
	Count   int   `json:"count"`
	Bytes   int64 `json:"bytes"`
	Corrupt int   `json:"corrupt"`
}
