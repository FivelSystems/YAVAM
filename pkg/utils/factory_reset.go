package utils

import (
	"os"
	"time"
)

const (
	eraseAttempts   = 10
	eraseRetryDelay = time.Second
)

// EraseDataDir deletes everything YAVAM keeps about its user. Call it before this
// process opens the log or the database: Windows refuses to delete open files. It
// retries because the previous process may still be closing its own.
func EraseDataDir() error {
	os.RemoveAll(LegacyLogsDir())
	return eraseWithRetry(DataDir(), eraseAttempts, eraseRetryDelay)
}

func eraseWithRetry(dir string, attempts int, delay time.Duration) error {
	var err error
	for attempt := 1; attempt <= attempts; attempt++ {
		if err = os.RemoveAll(dir); err == nil {
			return nil
		}
		if attempt < attempts {
			time.Sleep(delay)
		}
	}
	return err
}
