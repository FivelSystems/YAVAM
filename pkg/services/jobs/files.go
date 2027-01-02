package jobs

import (
	"context"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"syscall"
)

// PartSuffix marks a file that is still being written. Scans ignore such files.
const PartSuffix = ".yavam-part"

const copyBufferSize = 1 << 20

// CopyFile copies source to target without ever showing half a file there, and
// without replacing one. The time of the last change is kept.
func CopyFile(ctx context.Context, source, target string, progress func(bytes int64)) error {
	return WriteNew(target, func(part *os.File) error { return CopyInto(ctx, part, source, progress) })
}

// CopyInto fills part with the content of source and the time of its last change.
func CopyInto(ctx context.Context, part *os.File, source string, progress func(bytes int64)) error {
	from, err := os.Open(source)
	if err != nil {
		return err
	}
	defer from.Close()
	if err := CopyStream(ctx, part, from, progress); err != nil {
		return err
	}
	info, err := from.Stat()
	if err != nil {
		return err
	}
	// Losing the time of the original is no reason to lose the copy.
	_ = os.Chtimes(part.Name(), info.ModTime(), info.ModTime())
	return nil
}

// WriteWhole creates target from what write produces. If write fails, nothing is left.
func WriteWhole(target string, write func(file io.Writer) error) error {
	return WriteNew(target, func(part *os.File) error { return write(part) })
}

// ReplaceWhole is WriteWhole for a target that may exist and is only replaced
// once the new file is complete.
func ReplaceWhole(target string, write func(file io.Writer) error) error {
	return writePart(target, func(part *os.File) error { return write(part) }, os.Rename)
}

// WriteNew is WriteWhole for writers that also read back what they wrote.
func WriteNew(target string, write func(part *os.File) error) error {
	if _, err := os.Lstat(target); err == nil {
		return &fs.PathError{Op: "create", Path: target, Err: fs.ErrExist}
	}
	return writePart(target, write, MoveWithoutReplacing)
}

// WriteInPlaceOf is WriteNew for a target that exists. Once the new file is
// complete, retire takes the old one away.
func WriteInPlaceOf(target string, write func(part *os.File) error, retire func() error) error {
	return writePart(target, write, func(from, to string) error {
		if err := retire(); err != nil {
			return err
		}
		return MoveWithoutReplacing(from, to)
	})
}

func writePart(target string, write func(part *os.File) error, move func(from, to string) error) (err error) {
	part, err := os.CreateTemp(filepath.Dir(target), filepath.Base(target)+".*"+PartSuffix)
	if err != nil {
		return err
	}
	defer func() {
		if err != nil {
			err = errors.Join(err, os.Remove(part.Name()))
		}
	}()
	err = errors.Join(write(part), part.Close())
	if err != nil {
		return err
	}
	return move(part.Name(), target)
}

// MoveWithoutReplacing renames a file, and fails if the new name is taken, which
// os.Rename would overwrite.
func MoveWithoutReplacing(from, to string) error {
	source, err := syscall.UTF16PtrFromString(from)
	if err != nil {
		return err
	}
	target, err := syscall.UTF16PtrFromString(to)
	if err != nil {
		return err
	}
	if err := syscall.MoveFile(source, target); err != nil {
		return &os.LinkError{Op: "move", Old: from, New: to, Err: err}
	}
	return nil
}

// CopyStream is io.Copy that can be stopped and reports how far it is.
func CopyStream(ctx context.Context, target io.Writer, source io.Reader, progress func(bytes int64)) error {
	buffer := make([]byte, copyBufferSize)
	var copied int64
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		read, readErr := source.Read(buffer)
		if read > 0 {
			if _, err := target.Write(buffer[:read]); err != nil {
				return err
			}
			copied += int64(read)
			progress(copied)
		}
		if readErr == io.EOF {
			return nil
		}
		if readErr != nil {
			return readErr
		}
	}
}
