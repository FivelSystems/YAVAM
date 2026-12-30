package utils

import (
	"os"
	"path/filepath"
)

const dataDirEnvVar = "YAVAM_DATA_DIR"

// DataDir is the single definition of where YAVAM keeps its own data (database,
// settings, credentials, logs, thumbnails). Factory reset deletes this folder, so
// every caller must resolve it here: a second definition could wipe or write to
// the real user's data from a sandboxed run.
//
// YAVAM_DATA_DIR takes precedence, then the build's default: the devlibrary
// sandbox for `wails dev`, %AppData%\YAVAM for released builds.
func DataDir() string {
	if override := os.Getenv(dataDirEnvVar); override != "" {
		return override
	}
	return defaultDataDir()
}

// LegacyLogsDir is the sibling log folder written by older builds.
func LegacyLogsDir() string {
	return filepath.Join(filepath.Dir(DataDir()), "YAVAM_Logs")
}
