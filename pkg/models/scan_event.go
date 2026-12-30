package models

// ScanEvent is the single envelope for every scan and install-progress event
// ("package:discovered", "package:scanned", "scan:analysis:complete",
// "scan:stage", "scan:complete", "scan:error", "scan:progress") on both the
// desktop bridge and the web server's SSE stream. LibraryPath is the configured
// library as stored by the app, so clients can drop events for a library they
// are not viewing.
type ScanEvent struct {
	LibraryPath string `json:"libraryPath"`
	Payload     any    `json:"payload"`
}
