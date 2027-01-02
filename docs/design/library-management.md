# Library management: technical design

> **Status:** Implemented for 1.4. Capability: [library-management.md](../roadmap/library-management.md).

## Where settings live

The `libraries` table holds one row per library: path, label, permissions, password
hash, download limits, whether subfolders are read, and when it was last scanned
completely. `models.Library` is what leaves the backend. It says whether a password
exists, never the password or its hash.

Which libraries are *shown together* is a per-device choice in `localStorage`.

## Which folders can be a library

`pkg/gamefolder` decides, and every way of adding or moving a library goes through it
(`Manager.AddLibrary`, `Manager.MoveLibrary`). The folder field asks it beforehand with
`CheckLibraryFolder` and shows the same words. It only reads.

A **game folder** holds `VaM.exe`, or `AddonPackages`, `Custom` and `Saves` together. A
folder's own name or place never decides.

| Folder | Answer |
| --- | --- |
| `AddonPackages` of a game, or inside it | accepted |
| a game folder, or the folder directly around one | refused |
| `Custom` or `Saves` of a game, or inside them | refused |
| any other folder inside a game folder | accepted |
| `Custom` and `Saves` without a game | accepted with a note |
| the whole drive Windows is on | refused |
| another whole drive | accepted with a note, unless a game lies directly on it |

A refusal offers the game's `AddonPackages` if it exists and only one game is meant. A
folder reached through a link or junction is refused if either place would be. Libraries
that are already in the list are not checked again and keep opening.

### Libraries that were there before

A library on a folder that would be refused, other than a whole drive, is **paused**
(`Manager.PauseOf`). So is one with a game further down, which is noticed from the package
index: packages in an `AddonPackages` folder whose parent is a game folder. Everything
works as before, but nothing can be added. Plans lock such a target (`adding-paused`), and
the upload and install routes answer 409.

The way out is to switch it to `AddonPackages` (`Manager.SwitchToPackages`), on the
computer only:

- Only a library on the game folder itself moves files. Packages in `Custom` or `Saves`,
  in a library inside this one, or with a name that `AddonPackages` already has, stay.
- The move is a job. A file is renamed, or on another drive copied completely before the
  original goes, and never replaces one (`jobs.Relocate`).
- The library switches when every chosen file has arrived. Until then it stays as it was,
  and the job can be continued.
- Name, permissions, password and order stay with the library; ratings and favourites
  belong to the package names. The index starts empty and is filled by a scan.
- If `AddonPackages` is a library already, the old one can only be taken off the list.

## Permissions

Every route that takes a path resolves it to a library first and asks for one
permission (`pkg/server/library_access.go`):

| Permission | Covers |
| --- | --- |
| visible and unlocked | package list, pictures, contents, summaries |
| `canDownload` | a single file |
| `canDownloadMany` | many packages as one ZIP, within the library's limits |
| `canEdit` | scan, enable, disable, upload, install into it, delete |

- A hidden library is answered like a folder that is not a library at all.
- The library's path is its key, so signed-in devices receive it for the libraries
  they can see, locked ones included. The interface shows only the name.
- The interface hides what is not allowed (`useLibraryAccess`), which is a
  convenience and never the check.

### Locks

A locked library stays closed per session until `/api/library/unlock` accepts a
secret: the library's own password if it has one, otherwise a fresh pairing code, or
the main password where password sign-in is allowed. Wrong attempts slow down the next
ones per library and never end the session. Unlocking is kept in memory, so it ends
with the session or when YAVAM closes, and setting a new password or locking again
closes the library everywhere.

## Jobs

`pkg/services/jobs` runs bulk work one job per lane. A job belongs to the session that
started it; other devices do not see it. Each file is an item that either finishes or
is left out with one reason (`Trouble`). Two reasons end the whole job, because every
later file would fail too: a full drive and a source that stopped answering. Ended jobs
can be continued, which plans only what is left.

The states are pushed with the `jobs:changed` event. Closing, resetting or restoring
YAVAM and removing or moving a library check for unfinished jobs first.

Copies are written beside their target under a temporary name and renamed when
complete, so an interrupted copy never looks like a package.

## Counts

Library totals are read from the index (`DB.SummarizeLibrary`), not from the folder:
they are asked for after every change, and walking a large library each time is slow.

## Scans

The host runs one scan at a time. The interface queues scans of other libraries behind
the one of the open library (`useBackgroundScans`).
