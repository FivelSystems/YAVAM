package library

import (
	"os"
	"testing"
	"yavam/pkg/testenv"
)

func TestMain(m *testing.M) {
	os.Exit(testenv.RunIsolated(m))
}
