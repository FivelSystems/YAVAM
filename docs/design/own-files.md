# The user's own files

Scenes, looks and presets that a user saved in the game name the packages they use. YAVAM
reads these names to warn before a package goes that such a file needs, and to find packages
that nothing needs.

## What is read

- A library belongs to a game when it is the game's `AddonPackages` folder or lies inside it
  (`ownfiles.GameOf`). Other libraries, such as an archive, have no own files.
- The own files of such a game are read unless the user turns that off for the library. Further
  folders with `Custom` or `Saves` can be added as *only read*. They are not libraries: YAVAM
  shows no packages of them and never adds any. A folder is one or the other, never both.
  Decisions are kept in `own_file_choices` (migration 6) and cannot be rebuilt.
- Of each game, `Custom` and `Saves` are read, and there only `.json`, `.vap` and `.vaj`
  files. Links are followed, but no folder is read twice.
- **Strictly read-only.** Nothing is written, renamed or created in these folders.
- A file is read again only when its size or date changed. Results are kept in the database
  (`own_file_games`, `own_files`, `own_file_uses`) and can be rebuilt at any time.

Reading runs in the background: at the start, after a scan, and when a plan or Cleanup needs
the answer and the last reading is older than 30 seconds.

| State | Meaning |
|---|---|
| `off` | No library belongs to a game, or reading is turned off everywhere |
| `reading` | A game was not read to the end yet |
| `partial` | Something could not be read, so nobody can say that nothing uses a package |
| `done` | Everything was read |

Files and folders that could not be read are listed by name with a reason: no permission, in
use, a broken link, or not readable. The list has a button to try again. It opens from the
library, from the delete window and from a search for unused packages.

## When an own file loses a package

A game loads only what is in its own `AddonPackages`. Each own file needs one copy it can use
(`actions.lossOf`), in the version it names.

| What goes | Another copy | Result |
|---|---|---|
| The copy in the game | An equal or newer one in the same game | Nothing is lost |
| The copy in the game | Only in another library | The file stops working; the other library is named |
| A copy elsewhere | The game has one, even a disabled one | Nothing is lost |
| A copy elsewhere | The game has none | The file loses the last copy it could use |

Files in an *only read* folder belong to no game that YAVAM knows, so a copy in any library
saves them.

Corrupt copies count as no copy. Two libraries that lead to the same folder hold one copy.
Disabling counts only inside the game, because elsewhere the file can be enabled again.

## Where it shows

- **Deleting and disabling**: what own files need is left alone like what other packages
  need, until the user turns on *Even if others or your own files use them* or picks the
  package anyway. A warning never blocks. The last step names the files.
- **Dependencies that come along** stay while own files are not read completely.
- **Cleanup**: old versions that own files need start without a mark. Packages that can be
  downloaded again and are used by own files are in the *Needed* part.
- **Package details**: own files are listed under *Used by*, with the picture that the game
  saved beside them. If a file uses another copy than the one shown, a line says so.
- **Unused packages**: see below.

## Unused packages

`status:unused` finds packages that no package in any library depends on and no own file uses
(`Manager.UsageFor`). Both count for every version of a package, and disabled packages count as
well. It is only information: no label on the card, no warning, and no suggestion in Cleanup.

Nothing is called unused while that is not certain. The filter then shows "?" in place of a
number, and the search shows no package but the reason:

| Gap | Reason |
|---|---|
| `libraries` | A library was never read completely. One that was read before counts as read, even if its drive is not connected |
| `reading` | Own files are still being read |
| `partial` | Some own files could not be read |
| `unknown` | There is no answer, for example because the browser is a guest |

If own files are not read at all, packages are still called unused, and the details say that own
files were not checked. The answer is asked for again after every scan and every reading.

## Other devices

Names, folders, kinds and the number of own files never leave the computer. Devices only learn
that own files use a package they may see. The backend removes the rest
(`Viewer.SeesOwnFiles`), not the interface. The answer about unused packages names only
packages the device may see, and does not name libraries it cannot open. Folders, unread files
and pictures have no route in the web server. Guests learn nothing. Names of own files are not
written to the log.
