# Library Cleanup

> **Roadmap:** [Hub integration + Discover + Cleanup](../roadmap/hub-cleanup.md).

A screen that suggests which files of the open library could go, and deletes only what
the user confirms. It opens from **Cleanup** in the navigation menu. Right-click actions
on packages keep using [Library Optimization](library-optimization-ux.md).

## What it finds

A file is listed under one kind only, in this order.

| Kind | Rule | Starts picked |
|---|---|---|
| Duplicates | Same creator, name, version and size | The copies the keep rule does not choose |
| Old versions | A readable, higher version of the same package exists | Yes, with the exceptions below |
| Corrupt | The archive cannot be read | Yes |

Files that lack a creator or a name are never compared with each other. A corrupt newer
version never makes a working older one look replaceable.

### Keep rules for duplicates

- **In a folder** (default): the copy in a folder stays, optionally one particular folder.
  It decides only when exactly one copy fits.
- **Newest** / **Oldest**: by file date.

No rule gives up an enabled copy for a disabled one. Copies with different file names are
left to the user, because VaM finds packages by file name. When nothing can be suggested,
every copy stays until the user chooses. YAVAM never moves or renames a file to
consolidate copies. Changing the rule discards choices made by hand for duplicates.

### Old versions that start unticked

- Another package asks for exactly that version, even if that package is disabled.
- A package from another library depends on the family, and which version it asks for is
  not known here.
- The old version is enabled and the newer one is disabled.

## Requirements before suggesting

The last scan of the library must have finished. A partial list would make packages look
unused, so a running or cancelled scan shows an explanation instead of suggestions.
Guests see no suggestions.

## Deleting

1. **Review** lists every file with its folder and what stays instead of it. It warns when
   a package would have no copy left, only a disabled one, or only one under another file
   name.
2. Files are sent one per call, desktop through `App.CleanUpPackage`, web through
   `POST /api/cleanup`. Each call carries the reason, the size seen by the scan, and the
   file that stays.
3. The backend requires a configured library and both paths inside it, then verifies the
   suggestion on disk (`library.VerifyCleanup`):

   | Kind | Must still be true |
   |---|---|
   | All | The exact file exists, is a regular package file, and has the same size |
   | Duplicate | The copy that stays exists, is a different file, and is identical byte for byte |
   | Old version | The one that stays is readable, is the same package, and has a higher version |
   | Corrupt | The archive still cannot be read, and not merely because it is in use |

4. A file that fails a check is left alone and reported with the reason. The others go to
   the Recycle Bin. Drives without one are refused.
5. The library is scanned again.

An empty keeper means the user chose to keep no copy, which the review warned about.

## State

- The open screen lives in `ScreenContext`. Shortcuts that act on the package grid use
  `useLibraryKeybind`, which does nothing while another screen is open.
- "Never suggest this" is stored per library in `localStorage`, by file name.
