# Library Cleanup

> **Roadmap:** [Hub integration + Discover + Cleanup](../roadmap/hub-cleanup.md).

A screen that suggests which files of the open library could go. It opens from
**Cleanup** in the navigation menu and deletes nothing itself: what is marked goes to the
[pocket window](pocket-system.md), where it is confirmed.

## What it finds

The backend works the findings out (`pkg/services/actions/cleanup.go`), from every library
the device may see. A file is listed under one kind only, in this order.

| Kind | Rule | Starts marked |
|---|---|---|
| Duplicates | Same creator, name, version and size | The copies the keep rule does not choose |
| Old versions | A readable, higher version of the same package exists | Yes, with the exceptions below |
| Corrupt | The archive cannot be read | Yes |
| Available online | The VaM Hub offers the same file at no cost | Never |

Files that lack a creator or a name are never compared with each other. A corrupt newer
version never makes a working older one look replaceable.

### Keep rules for duplicates

- **In a folder** (default): the copy in a folder stays, optionally one particular folder.
  It decides only when exactly one copy fits.
- **Newest** / **Oldest**: by file date.

No rule gives up an enabled copy for a disabled one. Copies with different file names are
left to the user, because VaM finds packages by file name. When nothing can be suggested,
every copy stays until the user chooses; the card and a count below the rules say so. YAVAM never moves or renames a file to
consolidate copies. Changing the rule discards choices made by hand for duplicates.

### Old versions that start unmarked

- Another package asks for exactly that version, even if that package is disabled.
- The same is true for a package in another library that has no copy of its own.
- The old version is enabled and the newer one is disabled.
- A scene, look or preset of the user needs it, or not all of these were read yet
  ([own files](own-files.md)).

### Available online

These are local packages that can be freed up, because they can be downloaded again. The
VaM Hub is asked when Cleanup opens, only while looking online is on
([Discover](discover.md)), and again when the packages of the library change. The answer
outlives the screen. The Hub's public file list is compared on this computer first,
so only names that it lists anyway are sent. A package is listed when

- the Hub itself hands out a file of the same name and size, not another site;
- neither the package nor the Hub gives it a `PC` or `PC EA` license.

Others that the Hub has are only counted. So are packages its list still names but that were
taken down; those are mentioned on their own, because they cannot be downloaded again there. The list has two parts, both with the biggest
files first: **Not needed**, which no package in any library and no own file of the user depends on, and
**Needed**, where each file says who depends on it. Packages of the second part are handed
over with a reason of their own (`online-needed`), so nothing can slip from the first part
into it: a file picked as not needed is locked if something depends on it by the time it is
planned. The last step says how many packages will stop working properly, also those in
other libraries that have no copy of their own.

Without an answer from the Hub, nothing is listed.

The same answer says which corrupt files the Hub has in one piece. Replacing them is an
install: the old file goes to the Recycle Bin only after the new one arrived complete and
could be read.

## Requirements before suggesting

The last scan of the library must have finished. A partial list would make packages look
unused, so a running or cancelled scan shows an explanation instead of suggestions.
Guests, and devices that may not change the library, see no suggestions.

## Marks

A mark is a bin on a darkened picture, and it means "will be deleted" in every section. What
stays has no mark. Each section stands on its own: the bottom line and **Review** cover only
the open one, so nothing goes that is not on screen. Marks in the other sections are kept,
and the section stays open after deleting.

## Deleting

1. **Review** opens the pocket window with the marked files of the open section and the
   reason for each of them (`cleanup` in the request). A duplicate set says so when no copy, only a disabled
   one, or only one under another file name would stay.
2. The planner pairs each file with the one that stays instead of it, never with one that
   goes as well. Files listed as available online are looked up again, unless the Hub answered
   within the last hour. What it no longer offers is locked, and so is what was listed as not needed but is needed by now.
3. Files go one at a time. Right before each one, `library.VerifyCleanup` checks the reason
   on disk:

   | Kind | Must still be true |
   |---|---|
   | All | The exact file exists, is a regular package file, and has the same size |
   | Duplicate | The copy that stays exists, is a different file, and is identical byte for byte |
   | Old version | The one that stays is readable, is the same package, and has a higher version |
   | Available online | The Hub hands out the very same file, for free, at this moment (see below) |
   | Corrupt | The archive still cannot be read, and not merely because it is in use |

4. A file that fails a check is left alone and reported with the reason. The others go to
   the Recycle Bin. Drives without one are refused.

A duplicate without a copy that stays means the user chose to keep none, which both
windows warn about.

### Only what can be had again

This rule has no override. A file that goes because it is available online is deleted only
with proof, made right before (`hub.ConfirmSame`):

- The Hub is asked anew. What it said earlier does not count, and neither does its package
  list, which can name files that were taken down.
- The end of the file is loaded from the address a download would use. Its full size and the
  archive's list of contents, with a checksum for every entry, must equal the local file.
  The size in the Hub's own records is not proof, because it can be outdated.
- The Hub does not mark it as paid.

If the Hub does not answer, looking online was turned off, or anything differs, the file
stays. Dependencies and copies in other libraries that come along must pass too. Nothing can
prove that a creator will not take a package down later, so the files still go to the
Recycle Bin and the confirmation says so.

## Package menu

A right-click or a long press on a file opens the same menu as in the library
(`components/MenuArea.tsx`). Outside the library screen the menu acts on that one file
only, never on packages selected in the library, and it leaves the marks as they are.

## State

- The open screen lives in `ScreenContext`. Shortcuts that act on the package grid use
  `useLibraryKeybind`, which does nothing while another screen is open.
- "Never suggest this" is stored per library in `localStorage`, by file name.
