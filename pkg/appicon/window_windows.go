package appicon

import (
	"errors"
	"fmt"
	"os"
	"sync"
	"syscall"
	"unsafe"
)

var (
	user32 = syscall.NewLazyDLL("user32.dll")

	procCreateIconFromResourceEx = user32.NewProc("CreateIconFromResourceEx")
	procDestroyIcon              = user32.NewProc("DestroyIcon")
	procFindWindowExW            = user32.NewProc("FindWindowExW")
	procGetSystemMetrics         = user32.NewProc("GetSystemMetrics")
	procGetWindowThreadProcessID = user32.NewProc("GetWindowThreadProcessId")
	procSendMessageW             = user32.NewProc("SendMessageW")
)

const (
	wailsWindowClass = "wailsWindow"

	wmSetIcon         = 0x0080
	iconSmall         = 0
	iconBig           = 1
	smCxIcon          = 11
	smCxSmallIcon     = 49
	iconFormatVersion = 0x00030000
)

// ErrNoWindow means the app's window does not exist (yet).
var ErrNoWindow = errors.New("app window not found")

// Window shows icons on this process's main window, in its title bar and on the taskbar.
type Window struct {
	mu      sync.Mutex
	handles []uintptr
}

// Show replaces the window's icon.
func (w *Window) Show(icon *Icon) error {
	w.mu.Lock()
	defer w.mu.Unlock()

	window := findOwnWindow(wailsWindowClass)
	if window == 0 {
		return ErrNoWindow
	}

	var created []uintptr
	slots := []struct{ kind, metric uintptr }{{iconSmall, smCxSmallIcon}, {iconBig, smCxIcon}}
	for _, slot := range slots {
		side, _, _ := procGetSystemMetrics.Call(slot.metric)
		handle, err := createHandle(icon.closestTo(int(side)), side)
		if err != nil {
			destroy(created)
			return err
		}
		created = append(created, handle)
	}
	for index, slot := range slots {
		_, _, _ = procSendMessageW.Call(window, wmSetIcon, slot.kind, created[index])
	}
	destroy(w.handles)
	w.handles = created
	return nil
}

func createHandle(image iconImage, side uintptr) (uintptr, error) {
	handle, _, err := procCreateIconFromResourceEx.Call(
		uintptr(unsafe.Pointer(&image.png[0])), uintptr(len(image.png)), 1, iconFormatVersion, side, side, 0)
	if handle == 0 {
		return 0, fmt.Errorf("create icon: %w", err)
	}
	return handle, nil
}

func destroy(handles []uintptr) {
	for _, handle := range handles {
		_, _, _ = procDestroyIcon.Call(handle)
	}
}

// findOwnWindow looks only at this process, because another YAVAM may be closing during an update.
func findOwnWindow(class string) uintptr {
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
