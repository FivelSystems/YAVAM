//go:build !dev

package utils

import (
	"os"
	"path/filepath"
)

func defaultDataDir() string {
	configDir, _ := os.UserConfigDir()
	return filepath.Join(configDir, "YAVAM")
}
