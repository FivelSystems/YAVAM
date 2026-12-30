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

func TestDataDirDefault(t *testing.T) {
	t.Setenv(dataDirEnvVar, "")
	configDir, err := os.UserConfigDir()
	if err != nil {
		t.Skip("no user config dir")
	}
	userData := filepath.Join(configDir, "YAVAM")

	isUserData := DataDir() == userData
	if isUserData == isDevBuild {
		t.Errorf("DataDir() = %q with isDevBuild=%v", DataDir(), isDevBuild)
	}
}
