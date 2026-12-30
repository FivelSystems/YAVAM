package utils

import (
	"errors"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

// CREATE_BREAKAWAY_FROM_JOB allows the child to escape the parent's Windows
// Job Object. WebView2 (used by Wails) creates a job object that would
// otherwise kill all child processes when the parent exits.
const createBreakawayFromJob uint32 = 0x01000000

// RestartApplication restarts the current application process.
// It launches a new instance of the current executable and then terminates the current one.
// exitFunc is an optional callback to trigger the application exit (e.g. runtime.Quit).
// extraArgs are optional CLI arguments to pass to the new instance.
func RestartApplication(exitFunc func(), extraArgs ...string) error {
	executable, err := os.Executable()
	if err != nil {
		return err
	}

	// Hotfix: Handle Updater Rename Scenario
	// If we are running as ".old", it means we were just updated.
	// os.Executable() might return the ".old" path on Windows.
	// We MUST switch to the original ".exe" (the new version).
	if filepath.Ext(executable) == ".old" {
		log.Println("[Restart] Detected .old executable. Switching to new binary...")
		originalExe := strings.TrimSuffix(executable, ".old")
		if _, err := os.Stat(originalExe); err == nil {
			executable = originalExe
		} else {
			log.Printf("[Restart] Warning: Could not find new binary at %s, sticking with %s\n", originalExe, executable)
		}
	}

	// Launch new instance
	// We do NOT use HideWindow here, as verified by recent fixes.
	log.Printf("[Restart] Spawning new process: %s\n", executable)

	if err := startDetached(executable, append([]string{"--yavam-wait-for-exit"}, extraArgs...)); err != nil {
		log.Printf("[Restart] Failed to start process: %v\n", err)
		return err
	}

	// Schedule exit
	if exitFunc != nil {
		go func() {
			log.Println("[Restart] Exiting current process in 500ms...")
			time.Sleep(500 * time.Millisecond) // Grace period for UI cleanup
			exitFunc()
		}()
	} else {
		// Fallback if no specific exit func provided (e.g. CLI tools)
		go func() {
			log.Println("[Restart] Exiting current process (fallback) in 500ms...")
			time.Sleep(500 * time.Millisecond)
			os.Exit(0)
		}()
	}

	return nil
}

// startDetached launches the executable so that it outlives this process.
// Windows denies the breakaway when this process belongs to a job that does not
// allow it, so the launch is retried inside the job rather than not at all.
func startDetached(executable string, args []string) error {
	err := startProcess(executable, args, syscall.CREATE_NEW_PROCESS_GROUP|createBreakawayFromJob)
	if errors.Is(err, syscall.ERROR_ACCESS_DENIED) {
		log.Println("[Restart] Breakaway from the job was denied. Retrying without it...")
		err = startProcess(executable, args, syscall.CREATE_NEW_PROCESS_GROUP)
	}
	return err
}

// startProcess leaves the standard streams unset because a pipe closed by the
// exiting parent can kill the child.
func startProcess(executable string, args []string, creationFlags uint32) error {
	cmd := exec.Command(executable, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: creationFlags}
	if err := cmd.Start(); err != nil {
		return err
	}
	log.Printf("[Restart] Process started successfully (PID: %d)\n", cmd.Process.Pid)
	return cmd.Process.Release()
}
