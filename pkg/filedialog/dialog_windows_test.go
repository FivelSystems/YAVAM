package filedialog

import (
	"runtime"
	"syscall"
	"testing"
)

var procGetCurrentThreadID = syscall.NewLazyDLL("kernel32.dll").NewProc("GetCurrentThreadId")

func currentThread() uintptr {
	id, _, _ := procGetCurrentThreadID.Call()
	return id
}

func TestWindowsNeverRunOnTheCallingThread(t *testing.T) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	var used uintptr
	onOwnThread(func() { used = currentThread() })
	if used == 0 || used == currentThread() {
		t.Fatalf("ran on thread %d, the caller's is %d", used, currentThread())
	}
}

func TestWindowsAcceptsEveryKindOfDialog(t *testing.T) {
	zip := &Filter{Name: "Zip Files (*.zip)", Pattern: "*.zip"}
	cases := map[string]struct {
		kind    dialogKind
		options Options
	}{
		"folder": {folderDialog, Options{Title: "Select Library Folder"}},
		"open":   {openDialog, Options{Title: "Import", Filter: zip}},
		"save":   {saveDialog, Options{Title: "Export", FileName: "YAVAM_Backup.zip", Filter: zip}},
	}
	for name, test := range cases {
		t.Run(name, func(t *testing.T) {
			onOwnThread(func() {
				uninitialize, err := initializeCOM()
				if err != nil {
					t.Error(err)
					return
				}
				defer uninitialize()
				dialog, err := newDialog(test.kind, test.options)
				if err != nil {
					t.Error(err)
					return
				}
				dialog.release()
			})
		})
	}
}
