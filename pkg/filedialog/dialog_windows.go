// Package filedialog shows the folder, open and save windows of Windows.
//
// Each window runs on a thread of its own. Wails shows them on the thread that
// also runs the app's window, so a sleeping drive or a slow shell extension
// froze the whole app until the folder window was ready.
package filedialog

import (
	"runtime"
	"strings"
	"syscall"
	"unsafe"

	"yavam/pkg/appwindow"
)

// Filter is one entry of the file type list, such as "Zip Files" and "*.zip".
type Filter struct {
	Name, Pattern string
}

// Options describe a window. FileName and Filter do not apply to folders.
type Options struct {
	Title    string
	FileName string
	Filter   *Filter
}

// PickFolder returns the chosen folder, or "" when the user cancels.
func PickFolder(options Options) (string, error) {
	return ask(folderDialog, options)
}

// OpenFile returns the chosen file, or "" when the user cancels.
func OpenFile(options Options) (string, error) {
	return ask(openDialog, options)
}

// SaveFile returns the path to write to, or "" when the user cancels.
func SaveFile(options Options) (string, error) {
	return ask(saveDialog, options)
}

func ask(kind dialogKind, options Options) (path string, err error) {
	onOwnThread(func() {
		path, err = show(kind, options, appwindow.FindVisible())
	})
	return path, err
}

// onOwnThread runs work on a new thread and waits for it. The goroutine stays
// locked to its thread, so the thread ends with it and takes along whatever
// shell extensions left behind.
func onOwnThread(work func()) {
	done := make(chan struct{})
	go func() {
		defer close(done)
		runtime.LockOSThread()
		work()
	}()
	<-done
}

func show(kind dialogKind, options Options, owner uintptr) (string, error) {
	uninitialize, err := initializeCOM()
	if err != nil {
		return "", err
	}
	defer uninitialize()

	dialog, err := newDialog(kind, options)
	if err != nil {
		return "", err
	}
	defer dialog.release()

	err = dialog.call(methodShow, owner)
	if err == errCancelled {
		return "", nil
	}
	if err != nil {
		return "", err
	}
	return dialog.chosenPath()
}

func newDialog(kind dialogKind, options Options) (*comObject, error) {
	dialog, err := createInstance(kind.class, kind.iface)
	if err != nil {
		return nil, err
	}
	if err := configure(dialog, kind, options); err != nil {
		dialog.release()
		return nil, err
	}
	return dialog, nil
}

func configure(dialog *comObject, kind dialogKind, options Options) error {
	var flags uint32
	if err := dialog.call(methodGetOptions, uintptr(unsafe.Pointer(&flags))); err != nil {
		return err
	}
	if err := dialog.call(methodSetOptions, uintptr(flags|optionForceFileSystem|kind.flags)); err != nil {
		return err
	}
	if kind.memory != nil {
		if err := dialog.call(methodSetClientGUID, uintptr(unsafe.Pointer(kind.memory))); err != nil {
			return err
		}
	}
	if err := dialog.setText(methodSetTitle, options.Title); err != nil {
		return err
	}
	if options.FileName != "" {
		if err := dialog.setText(methodSetFileName, options.FileName); err != nil {
			return err
		}
	}
	if options.Filter == nil {
		return nil
	}
	return setFilter(dialog, *options.Filter)
}

func setFilter(dialog *comObject, filter Filter) error {
	name, err := syscall.UTF16PtrFromString(filter.Name)
	if err != nil {
		return err
	}
	pattern, err := syscall.UTF16PtrFromString(filter.Pattern)
	if err != nil {
		return err
	}
	fileType := &struct{ name, pattern *uint16 }{name, pattern}
	if err := dialog.call(methodSetFileTypes, 1, uintptr(unsafe.Pointer(fileType))); err != nil {
		return err
	}
	return dialog.setText(methodSetDefaultExtension, strings.TrimPrefix(filter.Pattern, "*."))
}
