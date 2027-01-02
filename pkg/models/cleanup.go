package models

// CleanupKind is why Cleanup suggested removing a file.
type CleanupKind string

const (
	CleanupDuplicate CleanupKind = "duplicate"
	CleanupObsolete  CleanupKind = "obsolete"
	CleanupCorrupt   CleanupKind = "corrupt"
	// CleanupOnline are healthy packages that can be downloaded again for free.
	CleanupOnline CleanupKind = "online"
	// CleanupOnlineNeeded are the same, although other packages depend on them. The
	// user picked them knowing that.
	CleanupOnlineNeeded CleanupKind = "online-needed"
)

// IsOnline reports whether a file goes only because it can be downloaded again.
func (k CleanupKind) IsOnline() bool { return k == CleanupOnline || k == CleanupOnlineNeeded }

// CleanupItem is one file the user confirmed for removal, with what the
// suggestion was based on so it can be verified again right before deleting.
type CleanupItem struct {
	FilePath string      `json:"filePath"`
	Kind     CleanupKind `json:"kind"`
	// Size is the file size the suggestion was based on.
	Size int64 `json:"size"`
	// KeeperPath is the identical copy or newer version that stays. Empty when
	// the user chose to keep none; unused for the other kinds.
	KeeperPath string `json:"keeperPath"`
}
