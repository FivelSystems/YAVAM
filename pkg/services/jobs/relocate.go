package jobs

import (
	"context"
	"errors"
	"fmt"
	"os"
	"syscall"
	"unsafe"
)

const errorNotSameDevice syscall.Errno = 17

var moveFileEx = syscall.NewLazyDLL("kernel32.dll").NewProc("MoveFileExW")

// Relocate moves a file without ever replacing one. On another drive it makes a whole
// copy first and only then removes the original, so there always is a complete file.
func Relocate(ctx context.Context, from, to string, progress func(bytes int64)) error {
	err := renameOnDrive(from, to)
	if !errors.Is(err, errorNotSameDevice) {
		return err
	}
	return copyAcross(ctx, from, to, progress)
}

func copyAcross(ctx context.Context, from, to string, progress func(bytes int64)) error {
	if err := CopyFile(ctx, from, to, progress); err != nil {
		return err
	}
	if err := os.Remove(from); err != nil {
		return errors.Join(fmt.Errorf("the original cannot be removed: %w", err), os.Remove(to))
	}
	return nil
}

// renameOnDrive fails for another drive, where Windows would otherwise copy the file
// in a way that cannot be stopped and shows half of it.
func renameOnDrive(from, to string) error {
	source, err := syscall.UTF16PtrFromString(from)
	if err != nil {
		return err
	}
	target, err := syscall.UTF16PtrFromString(to)
	if err != nil {
		return err
	}
	const noFlags = 0
	if moved, _, err := moveFileEx.Call(uintptr(unsafe.Pointer(source)), uintptr(unsafe.Pointer(target)), noFlags); moved == 0 {
		return &os.LinkError{Op: "move", Old: from, New: to, Err: err}
	}
	return nil
}
