package utils

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

const (
	restartedMarkerEnv   = "YAVAM_TEST_RESTARTED_MARKER"
	restartInsideJobEnv  = "YAVAM_TEST_RESTART_INSIDE_JOB"
	restartedProcessWait = 15 * time.Second
)

// TestMain lets the test binary stand in for the application: a copy started by
// RestartApplication records its arguments instead of running the tests.
func TestMain(m *testing.M) {
	marker := os.Getenv(restartedMarkerEnv)
	switch {
	case marker == "":
		os.Exit(m.Run())
	case os.Getenv(restartInsideJobEnv) != "":
		os.Unsetenv(restartInsideJobEnv)
		os.Exit(restartInsideJobWithoutBreakaway())
	default:
		os.Exit(recordRestart(marker))
	}
}

func recordRestart(marker string) int {
	if err := os.WriteFile(marker+".tmp", []byte(strings.Join(os.Args[1:], " ")), 0644); err != nil {
		return 1
	}
	if err := os.Rename(marker+".tmp", marker); err != nil {
		return 1
	}
	return 0
}

func restartInsideJobWithoutBreakaway() int {
	const (
		jobNotCreated = iota + 2
		jobNotAssigned
		breakawayUnexpectedlyAllowed
		restartFailed
	)
	kernel32 := syscall.NewLazyDLL("kernel32.dll")
	job, _, _ := kernel32.NewProc("CreateJobObjectW").Call(0, 0)
	if job == 0 {
		return jobNotCreated
	}
	currentProcess, _ := syscall.GetCurrentProcess()
	if assigned, _, _ := kernel32.NewProc("AssignProcessToJobObject").Call(job, uintptr(currentProcess)); assigned == 0 {
		return jobNotAssigned
	}
	if err := startProcess(os.Args[0], nil, createBreakawayFromJob); err == nil {
		return breakawayUnexpectedlyAllowed
	}
	exited := make(chan struct{})
	if err := RestartApplication(func() { close(exited) }, "--from-job"); err != nil {
		return restartFailed
	}
	<-exited
	return 0
}

func waitForRestartedArgs(t *testing.T, marker string) string {
	t.Helper()
	deadline := time.Now().Add(restartedProcessWait)
	for time.Now().Before(deadline) {
		if args, err := os.ReadFile(marker); err == nil {
			return string(args)
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatal("the restarted process never ran")
	return ""
}

func TestRestartApplicationStartsNewProcessThenExits(t *testing.T) {
	marker := filepath.Join(t.TempDir(), "restarted")
	t.Setenv(restartedMarkerEnv, marker)

	exited := make(chan struct{})
	if err := RestartApplication(func() { close(exited) }, "--factory-reset"); err != nil {
		t.Fatalf("RestartApplication: %v", err)
	}

	if args := waitForRestartedArgs(t, marker); args != "--yavam-wait-for-exit --factory-reset" {
		t.Errorf("restarted with args %q", args)
	}
	select {
	case <-exited:
	case <-time.After(5 * time.Second):
		t.Error("the current process was never asked to exit")
	}
}

func TestRestartApplicationWorksInsideJobThatDeniesBreakaway(t *testing.T) {
	marker := filepath.Join(t.TempDir(), "restarted")
	cmd := exec.Command(os.Args[0])
	cmd.Env = append(os.Environ(), restartedMarkerEnv+"="+marker, restartInsideJobEnv+"=1")
	if output, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("restart inside the job failed: %v\n%s", err, output)
	}
	if args := waitForRestartedArgs(t, marker); args != "--yavam-wait-for-exit --from-job" {
		t.Errorf("restarted with args %q", args)
	}
}

func TestStartDetachedReportsMissingExecutable(t *testing.T) {
	if err := startDetached(filepath.Join(t.TempDir(), "missing.exe"), nil); err == nil {
		t.Error("expected an error for a missing executable")
	}
}
