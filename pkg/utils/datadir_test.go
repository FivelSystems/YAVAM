package utils

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDataDirHonoursOverride(t *testing.T) {
	sandbox := filepath.Join(t.TempDir(), "sandbox")
	t.Setenv(dataDirEnvVar, sandbox)

	if got := DataDir(); got != sandbox {
		t.Errorf("DataDir() = %q, want %q", got, sandbox)
	}
	want := filepath.Join(filepath.Dir(sandbox), "YAVAM_Logs")
	if got := LegacyLogsDir(); got != want {
		t.Errorf("LegacyLogsDir() = %q, want %q", got, want)
	}
}

func TestDefaultDataDirIsUserDataOnlyInReleases(t *testing.T) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		t.Skip("no user config dir")
	}
	isUserData := defaultDataDir() == filepath.Join(configDir, "YAVAM")

	if isUserData != defaultsToUserData {
		t.Errorf("defaultDataDir() = %q, want user data folder: %v", defaultDataDir(), defaultsToUserData)
	}
}

func TestDataDirRefusesUserDataInTests(t *testing.T) {
	t.Setenv(dataDirEnvVar, "")
	defer func() {
		if recover() == nil {
			t.Error("DataDir() returned a folder in a test that did not set one")
		}
	}()
	DataDir()
}
