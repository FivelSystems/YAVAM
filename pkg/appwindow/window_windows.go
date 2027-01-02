// Package appwindow finds the main window of this process.
package appwindow

import (
	"os"
	"syscall"
	"unsafe"
)

const wailsWindowClass = "wailsWindow"

var (
	user32 = syscall.NewLazyDLL("user32.dll")

	procFindWindowExW            = user32.NewProc("FindWindowExW")
	procGetWindowThreadProcessID = user32.NewProc("GetWindowThreadProcessId")
	procIsWindowVisible          = user32.NewProc("IsWindowVisible")
)

// Find returns the handle of the main window, or 0 while there is none.
func Find() uintptr {
	return findOwn(wailsWindowClass)
}

// FindVisible returns the handle of the main window, or 0 while it is hidden in the tray.
func FindVisible() uintptr {
	window := Find()
	if visible, _, _ := procIsWindowVisible.Call(window); visible == 0 {
		return 0
	}
	return window
}

// findOwn looks only at this process, because another YAVAM may be closing during an update.
func findOwn(class string) uintptr {
	className, err := syscall.UTF16PtrFromString(class)
	if err != nil {
		return 0
	}
	var window uintptr
	for {
		window, _, _ = procFindWindowExW.Call(0, window, uintptr(unsafe.Pointer(className)), 0)
		if window == 0 {
			return 0
		}
		var processID uint32
		_, _, _ = procGetWindowThreadProcessID.Call(window, uintptr(unsafe.Pointer(&processID)))
		if int(processID) == os.Getpid() {
			return window
		}
	}
}
