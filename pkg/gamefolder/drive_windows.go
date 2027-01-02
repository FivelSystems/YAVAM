package gamefolder

import (
	"path/filepath"
	"syscall"
	"unsafe"
)

var getSystemWindowsDirectory = syscall.NewLazyDLL("kernel32.dll").NewProc("GetSystemWindowsDirectoryW")

// windowsDrive is the drive Windows runs from, such as "C:".
func windowsDrive() string {
	buffer := make([]uint16, syscall.MAX_PATH)
	length, _, _ := getSystemWindowsDirectory.Call(uintptr(unsafe.Pointer(&buffer[0])), uintptr(len(buffer)))
	if length == 0 || int(length) > len(buffer) {
		return ""
	}
	return filepath.VolumeName(syscall.UTF16ToString(buffer[:length]))
}
