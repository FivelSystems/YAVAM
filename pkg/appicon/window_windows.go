package appicon

import (
	"errors"
	"fmt"
	"sync"
	"syscall"
	"unsafe"

	"yavam/pkg/appwindow"
)

var (
	user32 = syscall.NewLazyDLL("user32.dll")

	procCreateIconFromResourceEx = user32.NewProc("CreateIconFromResourceEx")
	procDestroyIcon              = user32.NewProc("DestroyIcon")
	procGetSystemMetrics         = user32.NewProc("GetSystemMetrics")
	procSendMessageW             = user32.NewProc("SendMessageW")
)

const (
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

	window := appwindow.Find()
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
