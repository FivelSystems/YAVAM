package jobs

import (
	"errors"
	"io/fs"
	"syscall"
)

// Trouble is why an item could not be done, in terms people can act on.
type Trouble string

const (
	Busy    Trouble = "busy"    // another program has the file open
	Gone    Trouble = "gone"    // the file is not there any more
	Full    Trouble = "full"    // no space left
	Offline Trouble = "offline" // no connection
	Taken   Trouble = "taken"   // another file already has this name
	NoBin   Trouble = "no-bin"  // the drive has no Recycle Bin
	Denied  Trouble = "denied"  // no permission
	Changed Trouble = "changed" // not what it was when the user decided
	Differs Trouble = "differs" // not the same as the copy that would stay
	// Unobtainable files were to go because they can be downloaded again, and cannot.
	Unobtainable Trouble = "unobtainable"
	Damaged      Trouble = "damaged"  // what was downloaded is not a complete package
	Unlisted     Trouble = "unlisted" // anything else
)

// Error gives an error a trouble that its own type does not tell.
type Error struct {
	Trouble Trouble
	Err     error
}

func (e *Error) Error() string { return e.Err.Error() }
func (e *Error) Unwrap() error { return e.Err }

// Because marks err as the given trouble.
func Because(trouble Trouble, err error) error {
	if err == nil {
		return nil
	}
	return &Error{Trouble: trouble, Err: err}
}

const (
	errorSharingViolation syscall.Errno = 32
	errorLockViolation    syscall.Errno = 33
	errorHandleDiskFull   syscall.Errno = 39
	errorDiskFull         syscall.Errno = 112
)

// TroubleOf names what went wrong.
func TroubleOf(err error) Trouble {
	var known *Error
	var code syscall.Errno
	switch {
	case errors.As(err, &known):
		return known.Trouble
	case errors.As(err, &code) && (code == errorSharingViolation || code == errorLockViolation):
		return Busy
	case errors.As(err, &code) && (code == errorDiskFull || code == errorHandleDiskFull):
		return Full
	case errors.Is(err, fs.ErrNotExist):
		return Gone
	case errors.Is(err, fs.ErrExist):
		return Taken
	case errors.Is(err, fs.ErrPermission):
		return Denied
	}
	return Unlisted
}

// endsJob is true for troubles that every later item would run into as well.
func (t Trouble) endsJob() bool {
	return t == Full || t == Offline
}
