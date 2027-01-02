# The user's own files

> **Status:** Draft. The switch per library, reading further folders and pictures of own
> files are not built yet.

Scenes, looks and presets that a user saved in the game name the packages they use. YAVAM
reads these names to warn before a package goes that such a file needs.

## What is read

- A library belongs to a game when it is the game's `AddonPackages` folder or lies inside it
  (`ownfiles.GameOf`). Other libraries, such as an archive, have no own files.
- Of each game, `Custom` and `Saves` are read, and there only `.json`, `.vap` and `.vaj`
  files. Links are followed, but no folder is read twice.
- **Strictly read-only.** Nothing is written, renamed or created in these folders.
- A file is read again only when its size or date changed. Results are kept in the database
  (`own_file_games`, `own_files`, `own_file_uses`) and can be rebuilt at any time.

Reading runs in the background: at the start, after a scan, and when a plan or Cleanup needs
the answer and the last reading is older than 30 seconds.

| State | Meaning |
|---|---|
| `off` | No library belongs to a game |
| `reading` | A game was not read to the end yet |
| `partial` | Something could not be read, so nobody can say that nothing uses a package |
| `done` | Everything was read |

## When an own file loses a package

A game loads only what is in its own `AddonPackages`. Each own file needs one copy it can use
(`actions.lossOf`), in the version it names.

| What goes | Another copy | Result |
|---|---|---|
| The copy in the game | An equal or newer one in the same game | Nothing is lost |
| The copy in the game | Only in another library | The file stops working; the other library is named |
| A copy elsewhere | The game has one, even a disabled one | Nothing is lost |
| A copy elsewhere | The game has none | The file loses the last copy it could use |

Corrupt copies count as no copy. Two libraries that lead to the same folder hold one copy.
Disabling counts only inside the game, because elsewhere the file can be enabled again.

## Where it shows

- **Deleting and disabling**: what own files need is left alone like what other packages
  need, until the user turns on *Even if others or your own files use them* or picks the
  package anyway. A warning never blocks. The last step names the files.
- **Dependencies that come along** stay while own files are not read completely.
- **Cleanup**: old versions that own files need start without a mark. Packages that can be
  downloaded again and are used by own files are in the *Needed* part.
- **Package details**: own files are listed under *Used by*.

Wherever a package would otherwise look unused, an incomplete reading is mentioned.

## Other devices

Names, folders, kinds and the number of own files never leave the computer. Devices only learn
that own files use a package they may see. The backend removes the rest
(`Viewer.SeesOwnFiles`), not the interface. Guests learn nothing. Names of own files are not
written to the log.
