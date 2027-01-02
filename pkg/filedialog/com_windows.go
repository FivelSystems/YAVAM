package filedialog

import (
	"fmt"
	"syscall"
	"unsafe"
)

var (
	ole32 = syscall.NewLazyDLL("ole32.dll")

	procCoInitializeEx   = ole32.NewProc("CoInitializeEx")
	procCoUninitialize   = ole32.NewProc("CoUninitialize")
	procCoCreateInstance = ole32.NewProc("CoCreateInstance")
	procCoTaskMemFree    = ole32.NewProc("CoTaskMemFree")
)

const (
	apartmentThreaded = 0x2
	disableOLE1DDE    = 0x4
	inProcessServer   = 0x1

	optionPickFolders     = 0x20
	optionForceFileSystem = 0x40

	displayNameFileSystemPath = 0x80058000
)

// Positions in the method tables of IFileDialog and IShellItem, as declared in shobjidl_core.h.
const (
	methodRelease = 2

	methodShow                = 3
	methodSetFileTypes        = 4
	methodSetOptions          = 9
	methodGetOptions          = 10
	methodSetFileName         = 15
	methodSetTitle            = 17
	methodGetResult           = 20
	methodSetDefaultExtension = 22
	methodSetClientGUID       = 24

	methodGetDisplayName = 5

	methodCount = 27
)

// hresult is a failure reported by COM.
type hresult uint32

const errCancelled = hresult(0x800704C7)

func (h hresult) Error() string {
	return fmt.Sprintf("the file window reported 0x%08X", uint32(h))
}

func failure(result uintptr) error {
	if int32(result) >= 0 {
		return nil
	}
	return hresult(result)
}

type dialogKind struct {
	class, iface *syscall.GUID
	flags        uint32
	// memory lets Windows remember the last folder of this kind apart from the others.
	memory *syscall.GUID
}

var (
	openDialog = dialogKind{class: classFileOpen, iface: interfaceFileOpen}
	saveDialog = dialogKind{class: classFileSave, iface: interfaceFileSave}

	folderDialog = dialogKind{class: classFileOpen, iface: interfaceFileOpen, flags: optionPickFolders, memory: folderMemory}
)

var (
	classFileOpen     = &syscall.GUID{Data1: 0xDC1C5A9C, Data2: 0xE88A, Data3: 0x4DDE, Data4: [8]byte{0xA5, 0xA1, 0x60, 0xF8, 0x2A, 0x20, 0xAE, 0xF7}}
	interfaceFileOpen = &syscall.GUID{Data1: 0xD57C7288, Data2: 0xD4AD, Data3: 0x4768, Data4: [8]byte{0xBE, 0x02, 0x9D, 0x96, 0x95, 0x32, 0xD9, 0x60}}
	classFileSave     = &syscall.GUID{Data1: 0xC0B4E2F3, Data2: 0xBA21, Data3: 0x4773, Data4: [8]byte{0x8D, 0xBA, 0x33, 0x5E, 0xC9, 0x46, 0xEB, 0x8B}}
	interfaceFileSave = &syscall.GUID{Data1: 0x84BCCD23, Data2: 0x5FDE, Data3: 0x4CDB, Data4: [8]byte{0xAE, 0xA4, 0xAF, 0x64, 0xB8, 0x3D, 0x78, 0xAB}}
	folderMemory      = &syscall.GUID{Data1: 0x6E2B9C41, Data2: 0x3F0A, Data3: 0x4D57, Data4: [8]byte{0x9A, 0x1C, 0x52, 0xE8, 0x07, 0xB4, 0x6D, 0x93}}
)

type comObject struct {
	methods *[methodCount]uintptr
}

func initializeCOM() (uninitialize func(), err error) {
	result, _, _ := procCoInitializeEx.Call(0, apartmentThreaded|disableOLE1DDE)
	if err := failure(result); err != nil {
		return nil, err
	}
	return func() { _, _, _ = procCoUninitialize.Call() }, nil
}

func createInstance(class, iface *syscall.GUID) (*comObject, error) {
	var object *comObject
	result, _, _ := procCoCreateInstance.Call(
		uintptr(unsafe.Pointer(class)), 0, inProcessServer, uintptr(unsafe.Pointer(iface)), uintptr(unsafe.Pointer(&object)))
	return object, failure(result)
}

// call keeps pointers passed as arguments alive and in place, like the calls of package syscall.
//
//go:uintptrescapes
func (o *comObject) call(method int, arguments ...uintptr) error {
	result, _, _ := syscall.SyscallN(o.methods[method], append([]uintptr{uintptr(unsafe.Pointer(o))}, arguments...)...)
	return failure(result)
}

func (o *comObject) release() {
	_ = o.call(methodRelease)
}

func (o *comObject) setText(method int, text string) error {
	pointer, err := syscall.UTF16PtrFromString(text)
	if err != nil {
		return err
	}
	return o.call(method, uintptr(unsafe.Pointer(pointer)))
}

func (o *comObject) chosenPath() (string, error) {
	var item *comObject
	if err := o.call(methodGetResult, uintptr(unsafe.Pointer(&item))); err != nil {
		return "", err
	}
	defer item.release()

	var name *uint16
	if err := item.call(methodGetDisplayName, displayNameFileSystemPath, uintptr(unsafe.Pointer(&name))); err != nil {
		return "", err
	}
	defer func() { _, _, _ = procCoTaskMemFree.Call(uintptr(unsafe.Pointer(name))) }()
	return textAt(name), nil
}

func textAt(start *uint16) string {
	length := 0
	for *(*uint16)(unsafe.Add(unsafe.Pointer(start), length*2)) != 0 {
		length++
	}
	return syscall.UTF16ToString(unsafe.Slice(start, length))
}
