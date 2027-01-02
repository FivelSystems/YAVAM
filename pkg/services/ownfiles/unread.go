package ownfiles

import (
	"errors"
	"io/fs"
	"path/filepath"
	"syscall"
)

// unreadNamed is how many unread items are kept by name. All of them are counted.
const unreadNamed = 200

// Reason is why something could not be read.
type Reason string

const (
	Denied     Reason = "denied"
	InUse      Reason = "in-use"
	LeadsAway  Reason = "broken-link"
	Unreadable Reason = "unreadable"
)

// Unread is a file or folder that could not be read.
type Unread struct {
	Name   string `json:"name"`
	Kind   string `json:"kind"`
	Folder string `json:"folder"`
	Reason Reason `json:"reason"`
}

func describeUnread(relPath string, isFolder bool, err error) Unread {
	item := Unread{Reason: reasonOf(err)}
	if item.Name, item.Kind, item.Folder = Describe(relPath); isFolder {
		item.Name, item.Kind = filepath.Base(relPath), "folder"
	}
	return item
}

func reasonOf(err error) Reason {
	const sharingViolation, lockViolation syscall.Errno = 32, 33
	switch {
	case errors.Is(err, fs.ErrPermission):
		return Denied
	case errors.Is(err, fs.ErrNotExist):
		return LeadsAway
	case errors.Is(err, sharingViolation), errors.Is(err, lockViolation):
		return InUse
	}
	return Unreadable
}
